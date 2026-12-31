import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
// post-processing disabled
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { soundEffects } from '../audio/SoundEffects';
import { getEnemyDef } from '../data/enemiesData';
import { QUESTS_DATA } from '../data/questsData';
import { getCraftingRecipeDef, getGatheringNodeDef } from '../data/skillsData';
import { getItemDef, getItemExamineLine } from '../engine/items';
import { CombatStyle, GameEvent, GameState, GroundLootItem } from '../engine/types';
import {
  DEFAULT_PLAYER_X,
  DEFAULT_PLAYER_Z,
  DEFAULT_PLAYER_ROT_Y
} from '../engine/state';
import { calculateCombatLevel } from '../engine/xp';
import {
  ArticulatedMonsterRig,
  ArticulatedNpcRig,
  ArticulatedPlayerRig,
  WeaponAnimKind,
  applyPlayerAppearance,
  getWeaponAnimKind
} from './ActorModels';
import {
  animateSculptedMonster,
  animateSculptedNpc,
  animateSculptedPlayer,
  createSculptedMonster,
  createSculptedNpc,
  createSculptedPlayer,
  syncSculptedPlayerEquipment
} from '../world/fantasyCharacters';
import {
  TERRAIN_SPLAT_BLEND_CONFIG,
  createDirectionalSignpost,
  createLawnWildflowerField,
  createMagicProjectileTrail,
  createMeleeSlashArc,
  createMossySteppingStones,
  createWorldEdgeMountainRange,
  disposeObject3D,
  resolveGearTier,
  type MagicTrailEffect,
  type SlashArcEffect
} from '../world/fantasyTerrain';
import { HitsplatManager } from './HitsplatManager';
import { ProceduralTextureLibrary, createProceduralTextures } from './ProceduralTextures';
import {
  TWILIGHT_SUN_DIR,
  applyTwilightShader,
  createContactShadowDisc,
  getFoundationStripAoTexture
} from './TwilightShader';
import { WaterMesh, createWaterMesh } from './WaterShader';
import { WorldCollider, WorldCollisionSystem } from './WorldCollision';
import { TerrainEdgeBlender, sampleTerrainColorGrid, type TerrainEdgePatch } from './terrainEdges';
import { buildDawnportExpansion, type GrassKeepout } from '../world/dawnportExpansion';
import { buildAmbientTownLife } from '../world/ambientTownLife';
import {
  buildOakhavenCellar,
  isPointInCellar,
  CELLAR_OFFSET_X,
  CELLAR_OFFSET_Y,
  CELLAR_OFFSET_Z,
  CELLAR_SPAWN_POS,
  KEEP_EXIT_POS,
  CELLAR_BOUNDS,
  type OakhavenCellarInstance
} from '../world/oakhavenCellar';
import {
  buildEcosystemClusters,
  CAMP_MONSTER_SPAWNS,
  createOreVeinMaterial,
  getOreVeinDef,
  isOnPathOrPlaza,
  rebakeNavigationGrid,
  type OreVeinType
} from '../world/ecosystemClusters';
import {
  NavGrid,
  normalizeYawAngle,
  pickWanderTarget,
  rotateYawToward,
  type NavWaypoint
} from '../world/NavGrid';
import { ContactShadowManager } from './ContactShadows';
import {
  createIronBandedBarrel,
  createIronBandedCrate,
  createLighthouseLanternCrown,
  createMedievalStreetlamp,
  createOreBoulder,
  createSculptedFountain,
  createSculptedTree
} from '../world/fantasyAssets';
import {
  createArchedGateway,
  createBlacksmithForge,
  createCastleTower,
  createCurtainWallSegment,
  createHarborBreakwaterLighthouse,
  createMarketStall,
  createTimberFramedBuilding,
  type MarketStallDisplayKind
} from '../world/fantasyArchitecture';

export const DEFAULT_STAGE_WIDTH = 844;
export const DEFAULT_STAGE_HEIGHT = 390;
export const DEFAULT_ASPECT = DEFAULT_STAGE_WIDTH / DEFAULT_STAGE_HEIGHT;

export const MIN_CAMERA_DISTANCE = 2.2;
export const MAX_CAMERA_DISTANCE = 14.0;
export const HERO_CLOSEUP_DISTANCE = 2.6;
export const NPC_DIALOGUE_DISTANCE = 2.55;
export const DEFAULT_CAMERA_DISTANCE = 9.4;
export const DEFAULT_CAMERA_PITCH_DEG = 28;
export const DEFAULT_CAMERA_PITCH = THREE.MathUtils.degToRad(DEFAULT_CAMERA_PITCH_DEG);
export const CELLAR_MIN_CAMERA_DISTANCE = 1.85;
export const CELLAR_DEFAULT_CAMERA_DISTANCE = 2.65;
export const CELLAR_MAX_CAMERA_DISTANCE = 4.4;
export const CELLAR_MIN_CAMERA_PITCH = 0.08;
export const CELLAR_DEFAULT_CAMERA_PITCH = 0.2;
export const CELLAR_MAX_CAMERA_PITCH = 0.38;
export const CELLAR_ENTRY_CAMERA_YAW = Math.PI - 0.36;
export const CELLAR_CAMERA_BOUNDS = {
  minX: 491.38,
  maxX: 508.62,
  minZ: 492.38,
  maxZ: 507.62,
  minY: CELLAR_OFFSET_Y + 0.65,
  maxY: CELLAR_OFFSET_Y + 3.75
};
export type CameraFocusMode = 'gameplay' | 'character_creation' | 'npc_dialogue';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const WORLD_MIN_X = -170;
export const WORLD_MAX_X = 170;
export const WORLD_MIN_Z = -170;
export const WORLD_MAX_Z = 170;

const HARBOR_SHALLOW_COLOR = new THREE.Color('#2587a6');
const HARBOR_DEEP_COLOR = new THREE.Color('#134e6f');

export const KEEP_HALF_X = 21.5;
export const NORTH_WALL_Z = -16.0;
export const SOUTH_WALL_Z = 15.0;
export const GATE_ARCH_HALF_W = 3.2;
export const SOUTH_ARCH_HALF_W = 3.2;
export const EAST_ARCH_HALF_W = 3.2;
export const SILVERBROOK_RIVER_X = 54.0;
export const DAWNPORT_CENTER_X = 102.0;
export const DAWNPORT_CENTER_Z = 6.0;
// 2x Dawnport footprint: land x ∈ [44, 160], z ∈ [-64, 76] (kept in sync with
// dawnportExpansion.ts and getTerrainHeight / the harbor water mesh).
export const DAWNPORT_MIN_X = 44.0;
export const DAWNPORT_MAX_X = 160.0;
export const POND_CENTER_X = -13.2;
export const POND_CENTER_Z = 7.6;
export const POND_WATER_Y = 0.02;
export const OCEAN_WATER_Y = -0.18;
export const ACTOR_RADIUS = 0.36;

/** Radians per second ambient NPCs turn when facing a new NavGrid waypoint. */
export const NPC_YAW_TURN_SPEED = 2.8;

/** Radians per second monsters/animals turn when facing a waypoint or the player. */
export const MONSTER_YAW_TURN_SPEED = 3.2;

const FOG_COLOR_HEX = '#2d2236';
const FOG_DENSITY = 0.0035;
const RUN_SPEED = 6.0;
const WALK_SPEED = 3.3;

const SUN_DIR = TWILIGHT_SUN_DIR;
const MOON_DIR = new THREE.Vector3(-0.36, 0.24, -0.9).normalize();

// ---------------------------------------------------------------------------
// Silverbrook River / Saltmere Cove water junction
// ---------------------------------------------------------------------------
const RIVER_PLANE_WIDTH = 11.5;
const RIVER_PLANE_DEPTH = 185;
const RIVER_PLANE_CENTER_Z = -20;
const RIVER_PLANE_MIN_X = SILVERBROOK_RIVER_X - RIVER_PLANE_WIDTH * 0.5;
const RIVER_PLANE_MAX_X = SILVERBROOK_RIVER_X + RIVER_PLANE_WIDTH * 0.5;
const OCEAN_PLANE_WIDTH = 148;
const OCEAN_PLANE_DEPTH = 42;
const OCEAN_PLANE_CENTER_Z = 52.5;
const WATER_GRID_Z_STEP = 0.5;

interface WaterGridRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  segmentsX: number;
}

/**
 * Build one merged water surface for the Saltmere Cove ocean and the Silverbrook
 * river. The ocean is split into west/east dense grids around the river channel
 * and the river grid fills the channel through the ocean's southern apron. All
 * grids share a common world-Z lattice, so the shared edges are collinear and
 * continuous; world-space waves keep the ripple phase aligned across the seam.
 * The result is a single BufferGeometry: no overlapping coplanar water, no
 * z-fighting seam, and one continuous surface at OCEAN_WATER_Y.
 *
 * Coordinates are in the ocean plane's local space (x, y = OCEAN_PLANE_CENTER_Z
 * - worldZ) before the final -PI/2 rotation, matching the ocean mesh position.
 */
function createUnifiedRiverOceanGeometry(): THREE.BufferGeometry {
  const halfW = OCEAN_PLANE_WIDTH * 0.5;
  const halfD = OCEAN_PLANE_DEPTH * 0.5;
  const riverLocalMinY = -halfD; // worldZ = OCEAN_PLANE_MAX_Z (73.5)
  const riverLocalMaxY =
    OCEAN_PLANE_CENTER_Z - (RIVER_PLANE_CENTER_Z - RIVER_PLANE_DEPTH * 0.5); // worldZ = -112.5
  const grids: WaterGridRect[] = [
    // Ocean west of the river channel
    { minX: -halfW, maxX: RIVER_PLANE_MIN_X, minY: -halfD, maxY: halfD, segmentsX: 64 },
    // Ocean east of the river channel
    { minX: RIVER_PLANE_MAX_X, maxX: halfW, minY: -halfD, maxY: halfD, segmentsX: 16 },
    // River through the mouth, extended to the ocean's southern apron
    {
      minX: RIVER_PLANE_MIN_X,
      maxX: RIVER_PLANE_MAX_X,
      minY: riverLocalMinY,
      maxY: riverLocalMaxY,
      segmentsX: 32
    }
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (const grid of grids) {
    const segmentsZ = Math.max(1, Math.round((grid.maxY - grid.minY) / WATER_GRID_Z_STEP));
    const cols = grid.segmentsX + 1;
    const rows = segmentsZ + 1;
    for (let j = 0; j < rows; j++) {
      const y = grid.minY + ((grid.maxY - grid.minY) * j) / segmentsZ;
      for (let i = 0; i < cols; i++) {
        const x = grid.minX + ((grid.maxX - grid.minX) * i) / grid.segmentsX;
        positions.push(x, y, 0);
        uvs.push(i / grid.segmentsX, j / segmentsZ);
      }
    }
    for (let j = 0; j < segmentsZ; j++) {
      for (let i = 0; i < grid.segmentsX; i++) {
        const a = vertexOffset + j * cols + i;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    vertexOffset += cols * rows;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

const WORLD_SPACE_WAVES_FLAG = 'worldSpaceWaterWaves';

/**
 * Sample the river/ocean ripples in world space instead of local mesh space.
 * The merged mesh's grids live in different local ranges, so world-space waves
 * guarantee the river mouth and the ocean apron share one continuous surface
 * as they animate.
 */
function useWorldSpaceWaterWaves(mesh: WaterMesh): void {
  const material = mesh.material as THREE.ShaderMaterial;
  if (material.userData[WORLD_SPACE_WAVES_FLAG]) return;
  material.vertexShader = material.vertexShader
    .replace(
      'float w1 = sin(pos.x * 1.45',
      'vec4 waterWorldPos0 = modelMatrix * vec4(pos, 1.0);\n    float w1 = sin(waterWorldPos0.x * 1.45'
    )
    .replace(/pos\.x/g, 'waterWorldPos0.x')
    .replace(/pos\.z/g, 'waterWorldPos0.z');
  material.userData[WORLD_SPACE_WAVES_FLAG] = true;
  material.needsUpdate = true;
}

/**
 * Create the unified river + Saltmere Cove water mesh. The ocean plane has a
 * channel for the river instead of overlapping it, so the two bodies never
 * intersect as separate coplanar planes.
 */
function createUnifiedRiverOceanWaterMesh(textures: ProceduralTextureLibrary): WaterMesh {
  const mesh = createWaterMesh({
    width: OCEAN_PLANE_WIDTH,
    depth: OCEAN_PLANE_DEPTH,
    segments: 1,
    deepColor: '#0e2842',
    shallowColor: '#1f536e',
    foamColor: '#6f9fae',
    sunColor: '#ffbe6b',
    twilightColor: '#2d2552',
    fogColor: FOG_COLOR_HEX,
    fogDensity: FOG_DENSITY,
    sunDirection: SUN_DIR,
    normalMap: textures.getWaterNormal(1, 1),
    isOcean: true
  });
  mesh.geometry.dispose();
  mesh.geometry = createUnifiedRiverOceanGeometry();
  useWorldSpaceWaterWaves(mesh);
  return mesh;
}

export interface SceneInteraction {
  type:
    | 'gathering'
    | 'combat'
    | 'cooking'
    | 'smithing'
    | 'crafting'
    | 'npc'
    | 'shop'
    | 'bank'
    | 'inspect'
    | 'loot'
    | 'move';
  id?: string;
  name?: string;
  examine?: string;
  spawnId?: string;
  lootId?: number;
  targetPos?: THREE.Vector3;
}

export interface SceneShellOptions {
  onHoverChange?: (label: string | null) => void;
  onZoomChange?: (distance: number) => void;
  onEnemyPursuitChange?: (
    spawnId: string,
    enemyId: string,
    aggroed: boolean,
    inAttackRange: boolean
  ) => void;
  onEnemyLeash?: (spawnId: string) => void;
}

export interface ScreenTargetInfo {
  type: string;
  id?: string;
  name?: string;
  spawnId?: string;
  lootId?: number;
  x: number;
  y: number;
  inBounds: boolean;
}

export interface CameraStateInfo {
  yaw: number;
  pitch: number;
  pitchDeg: number;
  distance: number;
  targetDistance: number;
  focusMode: CameraFocusMode;
  lookAtY: number;
  playerX: number;
  playerZ: number;
}

export interface TargetStateInfo {
  targetedSpawnId: string | null;
  enemyId: string | null;
  weaponRange: number;
  targetRingVisible: boolean;
}

export interface GroundLootTargetInfo {
  lootId: number;
  itemId: string;
  quantity: number;
  x: number;
  z: number;
}

export interface ContextMenuAction {
  label: string;
  priority: number;
  interaction?: SceneInteraction;
  point?: THREE.Vector3;
  isCancel?: boolean;
  action: () => void;
}

export function getWeaponRangeForStyle(style: CombatStyle): number {
  if (style === 'ranged_accurate') return 7.2;
  if (style === 'longrange' || style === 'magic_autocast') return 8.4;
  return 1.55; // melee
}

// Enemy attack ranges (tiles). Enemies close to these before attacking and never
// strike from out of range; beyond leash they drop aggro.
const ENEMY_MELEE_RANGE_TILES = 1.8;
const ENEMY_RANGED_RANGE_TILES = 7.0;

function getOsrsLevelColor(monsterLevel: number, playerLevel: number): string {
  const diff = monsterLevel - playerLevel;
  if (diff <= -10) return '#00ff00';
  if (diff <= -7) return '#40ff00';
  if (diff <= -4) return '#80ff00';
  if (diff <= -1) return '#c0ff00';
  if (diff === 0) return '#ffff00';
  if (diff <= 3) return '#ffc000';
  if (diff <= 6) return '#ff8000';
  if (diff <= 9) return '#ff4000';
  return '#ff0000';
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Clamp emissive intensity so bloom/tone-mapping passes never see NaN/Inf. */
const MAX_EMISSIVE_INTENSITY = 8.0;
function clampEmissiveIntensity(value: number): number {
  return Math.max(0, Math.min(MAX_EMISSIVE_INTENSITY, value));
}

const GRASS_CLEARANCE = 0.4;
const GRASS_EPS = 1e-6;

function grassRectDistance(
  x: number,
  z: number,
  r: { minX: number; maxX: number; minZ: number; maxZ: number }
): number {
  const dx = Math.max(r.minX - x, 0, x - r.maxX);
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return Math.hypot(dx, dz);
}

function tradeRoadCenterZ(x: number): number {
  return x < 50 ? -4.0 * smoothstep(22, 46, x) : -4.0 + 10.0 * smoothstep(58, 82, x);
}

/**
 * Returns true if (x, z) lies on the walkable wooden boardwalk piers / docks
 * extending over the Saltmere Cove ocean in the South Zone.
 */
export function getSilverbrookRiverCenterX(z: number): number {
  return SILVERBROOK_RIVER_X + Math.sin(z * 0.055) * 2.4;
}

export function isOnRiverBridge(x: number, z: number): boolean {
  // Main Trade Bridge (x in [49.5, 58.5], z in [-6.2, -1.8])
  if (x >= 49.5 && x <= 58.5 && z >= -6.2 && z <= -1.8) return true;
  // South Footbridge (x in [50.5, 59.5], z in [14.0, 17.6])
  if (x >= 50.5 && x <= 59.5 && z >= 14.0 && z <= 17.6) return true;
  return false;
}

export function isOnDawnportDock(x: number, z: number): boolean {
  // East waterfront pier over the expanded harbor sea (x in [150, 169], z in [0, 12]).
  // The old inner docks (x in [119, 136]) were pushed out to the new 2x waterfront.
  if (x >= 150.0 && x <= 169.0 && z >= 0.0 && z <= 12.0) return true;
  return false;
}

export function isOnCoastalDock(x: number, z: number): boolean {
  // Main north-south pier running from beach (z=31) to deep bay (z=52.5)
  if (Math.abs(x) <= 2.35 && z >= 31 && z <= 52.5) return true;
  // Western fishing wing pier at z ≈ 42..46
  if (x >= -14.5 && x <= -2.0 && z >= 41.5 && z <= 45.8) return true;
  // Eastern lobster pier at z ≈ 44..48.5
  if (x >= 2.0 && x <= 14.5 && z >= 43.5 && z <= 47.8) return true;
  return false;
}

/**
 * Deterministic sculpted terrain height shared across terrain vertices,
 * grounded props, NPCs, monsters, loot, and moving actors.
 * Covers the full 340x340 explorable world (x, z ∈ [-170, +170]):
 *  - Center (x ∈ [-21.5, 21.5], z ∈ [-16, 15]): Oakhaven Keep
 *  - South (z ∈ [+19, +64], x ∈ [-68, +68]): Saltmere Cove beach & ocean bay
 *  - North (z < -18): Whisperwood & Ironcrag Ridge
 *  - East Wilderness (x ∈ [22, 84]): Silverbrook Valley & Silverbrook River (x ≈ 54)
 *  - Far East (x ∈ [44, 160], z ∈ [-64, +76]): 2x Dawnport Harbor & Eastern Harbor Sea
 */
export function getTerrainHeight(x: number, z: number): number {
  let y = 0;

  // 1. Expanded SW courtyard sunken mill pond basin centered at (-13.2, 7.6)
  const pd = Math.hypot((x - POND_CENTER_X) / 4.2, (z - POND_CENTER_Z) / 3.0);
  if (pd < 1.28) {
    const basin = 1 - smoothstep(0.42, 1.2, pd);
    y -= basin * 0.52;
  }

  // 2. Central Keep level courtyard & wide radial cobblestone avenues
  const inKeepX = Math.abs(x) < KEEP_HALF_X + 1.5;
  const inKeepZ = z > NORTH_WALL_Z - 1.5 && z < SOUTH_WALL_Z + 1.5;
  if (inKeepX && inKeepZ && pd >= 1.22) {
    y = 0;
  }

  // Slight gentle rise behind Guildhall/Bank square for architectural depth (far enough from pond)
  const groveDist = Math.hypot((x + 15.5) / 5.5, (z + 8.0) / 4.0);
  if (groveDist < 1.15 && pd > 1.25 && Math.abs(x) > 4.0 && Math.abs(z) > 3.5) {
    y += (1 - smoothstep(0.25, 1.15, groveDist)) * 0.08;
  }

  // Keep central cobbled plaza and radial avenues completely level
  const plazaDist = Math.hypot(x, z);
  const onPlaza = 1 - smoothstep(3.2, 5.2, plazaDist);
  const onNSPath = (1 - smoothstep(2.0, 3.2, Math.abs(x))) * (z < 33 && z > -60 ? 1 : 0);
  const onEWPath = (1 - smoothstep(1.8, 2.8, Math.abs(z))) * (Math.abs(x) < 23.0 ? 1 : 0);
  const flatten = Math.max(onPlaza, onNSPath * 0.92, onEWPath * 0.92);
  y *= 1 - flatten;

  // 5. South Zone: Saltmere Cove sandy beach sloping into ocean bay (scoped to x in [-68, +68])
  if (z > 19 && Math.abs(x) <= 68) {
    const xFade = 1 - smoothstep(52, 68, Math.abs(x));
    const beachSlope = smoothstep(19, 35, z) * xFade;
    const waveShape = Math.sin(x * 0.11) * 0.1 + Math.cos(x * 0.055) * 0.07;
    const coveCurve = Math.abs(x) > 22 ? smoothstep(22, 48, Math.abs(x)) * 0.85 : 0;
    y -= beachSlope * (0.28 + waveShape) - coveCurve * xFade;
    if (z > 33.5) {
      const seaDrop = smoothstep(33.5, 48, z) * xFade;
      y -= seaDrop * 1.15;
    }
    // Warm sunlit coastal headlands framing Saltmere bay
    if (Math.abs(x) > 36 && Math.abs(x) <= 64 && z > 20) {
      const headland = smoothstep(36, 52, Math.abs(x)) * (1 - smoothstep(56, 66, Math.abs(x))) * smoothstep(20, 40, z);
      y += headland * (2.1 + 0.55 * Math.sin(z * 0.14));
    }
  }

  // 6. North Zone: Whisperwood rolling hills & Ironcrag Ridge outcrops (z < -18)
  if (z < -18 && x < 76) {
    const northFactor = smoothstep(-18, -28, z) * (1 - smoothstep(56, 76, x));
    const rolling =
      (Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.45 +
        Math.sin(x * 0.07 + z * 0.09) * 0.5 +
        0.25) *
      northFactor;
    const roadCenter = Math.sin((z + 16) * 0.09) * 3.0;
    const onNorthRoad = 1 - smoothstep(1.8, 4.2, Math.abs(x - roadCenter));
    y += rolling * (1 - onNorthRoad * 0.82);

    const ridgeMask =
      smoothstep(-32, -52, z) * smoothstep(8, 22, Math.abs(x)) * (1 - onNorthRoad * 0.6) * (1 - smoothstep(52, 74, x));
    if (ridgeMask > 0.01) {
      const rawRidge = ridgeMask * (1.8 + 0.55 * Math.sin(x * 0.21 + z * 0.17));
      const stepped = Math.floor(rawRidge * 2.5) / 2.5;
      y += rawRidge * 0.6 + stepped * 0.4;
    }
  }

  // 7. East Wilderness: Silverbrook Valley gentle hills (x in [22, 82])
  if (x > 22 && x < 84) {
    const eastBlend = smoothstep(22, 30, x) * (1 - smoothstep(74, 84, x));
    const valleyHills =
      (Math.sin(x * 0.09) * Math.cos(z * 0.08) * 0.65 +
        Math.sin(x * 0.045 - z * 0.065) * 0.55 +
        0.18) *
      eastBlend;
    // Flatten along winding Cobblestone Trade Road
    const tradeRoadZ = x < 50 ? -4.0 * smoothstep(22, 46, x) : -4.0 + 10.0 * smoothstep(58, 82, x);
    const onTradeRoad = 1 - smoothstep(2.0, 4.4, Math.abs(z - tradeRoadZ));
    // Flatten around south footbridge approach
    const onFootPath =
      (1 - smoothstep(1.8, 3.8, Math.abs(z - 15.8))) * smoothstep(42, 48, x) * (1 - smoothstep(62, 68, x));
    y += valleyHills * (1 - Math.max(onTradeRoad, onFootPath) * 0.9);
  }

  // 9. Dawnport Harbor level town terrace (2x footprint: x in [44, 160], z in [-64, +76])
  if (x >= 44 && x <= 160 && z >= -68 && z <= 80) {
    const townMask =
      smoothstep(44, 49, x) *
      (1 - smoothstep(155, 160, x)) *
      smoothstep(-64, -58, z) *
      (1 - smoothstep(70, 76, z));
    y *= 1 - townMask;
  }

  // 10. Silverbrook River carved north-south channel (x ≈ 54, z in [-110, +70]).
  // Applied after the Dawnport flatten so the river keeps cutting through the
  // western edge of the expanded ward instead of being filled in.
  if (x > 46 && x < 63 && z > -115 && z < 75) {
    const riverX = getSilverbrookRiverCenterX(z);
    const rd = Math.abs(x - riverX);
    if (rd < 5.6) {
      const riverMask = 1 - smoothstep(2.0, 5.2, rd);
      const zFade = smoothstep(-115, -95, z) * (1 - smoothstep(58, 75, z));
      y -= riverMask * zFade * 0.92;
    }
  }

  // 11. Eastern Harbor Sea basin (x > 160.5, z in [-64, +76])
  if (x > 160.5 && z >= -68 && z <= 80) {
    const seaZFade = smoothstep(-68, -58, z) * (1 - smoothstep(72, 80, z));
    const harborDrop = smoothstep(160.5, 166.0, x) * seaZFade;
    y -= harborDrop * 1.15;
  }

  // 12. Encircling outer horizon ridges rising outside the 340x340 explorable world (|x|, |z| > 167)
  const edgeX = Math.max(0, Math.abs(x) - 167);
  const edgeZ = Math.max(0, Math.abs(z) - 167);
  const edge = Math.hypot(edgeX, edgeZ);
  if (edge > 0) {
    const ramp = smoothstep(0, 14, edge);
    const ridge =
      0.72 +
      0.28 * Math.sin(x * 0.14 + z * 0.11) +
      0.18 * Math.cos(x * 0.25 - z * 0.21);
    // Keep south ocean and east harbor sea open toward horizon
    const southOpen = z > 130 && Math.abs(x) < 70 ? 0.08 : 1.0;
    const eastOpen = x > 160 && z > -64 && z < 76 ? 0.06 : 1.0;
    y += ramp * (5.2 + ridge * 6.4) * Math.min(southOpen, eastOpen);
  }

  return y;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uHorizonGoldColor;
  uniform vec3 uFogColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Twilight Princess & FFX gradient: molten gold/rose horizon -> amethyst -> deep indigo zenith
    vec3 col = mix(uHorizonGoldColor, uHorizonColor, smoothstep(0.0, 0.14, h));
    col = mix(col, uMidColor, smoothstep(0.09, 0.34, h));
    col = mix(col, uZenithColor, smoothstep(0.28, 0.88, h));

    // Warm golden-amber sunset bloom & crepuscular god-rays radiating from setting sun
    float sunAlign = max(0.0, dot(dir, normalize(uSunDir)));
    float sunsetGlow = pow(1.0 - h, 2.0) * pow(sunAlign, 1.55);
    col += uHorizonGoldColor * sunsetGlow * 1.12;
    float sunDisc = smoothstep(0.9958, 0.9980, sunAlign) * smoothstep(0.0, 0.045, h);
    col += vec3(1.0, 0.85, 0.54) * sunDisc * 1.65;
    float horizonBand = pow(1.0 - h, 5.2) * (0.35 + 0.65 * sunAlign);
    col += uHorizonGoldColor * horizonBand * 0.42;

    // Crepuscular volumetric sunbeams in sky dome
    float az = atan(dir.z - uSunDir.z, dir.x - uSunDir.x);
    float rayBands = pow(max(0.0, sin(az * 9.0 + uTime * 0.08) * 0.5 + 0.5), 4.0) * 0.6 +
                     pow(max(0.0, sin(az * 15.0 - uTime * 0.06 + 1.2) * 0.5 + 0.5), 5.0) * 0.4;
    float godRays = rayBands * pow(sunAlign, 3.0) * smoothstep(0.02, 0.16, h) * (1.0 - smoothstep(0.42, 0.8, h));
    col += vec3(1.0, 0.78, 0.42) * godRays * 0.52;

    // Multi-octave drifting volumetric twilight clouds with bright golden bottom-lit rims
    if (h > 0.02) {
      vec2 cloudUv = dir.xz / (h + 0.22) * 1.35;
      float c1 = vnoise(cloudUv + vec2(uTime * 0.012, uTime * 0.006));
      float c2 = vnoise(cloudUv * 2.1 - vec2(uTime * 0.018, -uTime * 0.009));
      float c3 = vnoise(cloudUv * 4.2 + vec2(-uTime * 0.01, uTime * 0.014));
      float density = smoothstep(0.44, 0.76, c1 * 0.56 + c2 * 0.3 + c3 * 0.14);
      density *= smoothstep(0.02, 0.15, h) * (1.0 - smoothstep(0.55, 0.92, h));
      vec3 cloudBase = mix(vec3(0.24, 0.18, 0.38), vec3(0.92, 0.58, 0.36), pow(sunAlign, 1.45) * 0.9 + (1.0 - h) * 0.38);
      vec3 cloudRim = vec3(1.0, 0.84, 0.56) * pow(sunAlign, 1.9) * 0.78;
      col = mix(col, cloudBase + cloudRim, density * 0.68);
    }

    // Glowing crescent moon & halo
    vec3 mDir = normalize(uMoonDir);
    float moonDot = dot(dir, mDir);
    float halo = pow(max(0.0, moonDot), 32.0) * 0.32 + pow(max(0.0, moonDot), 7.0) * 0.11;
    col += vec3(0.58, 0.72, 1.0) * halo;

    float disc = smoothstep(0.9964, 0.9973, moonDot);
    float cutDot = dot(dir, normalize(mDir + vec3(0.03, 0.02, 0.0)));
    float shadowMask = 1.0 - smoothstep(0.9966, 0.9975, cutDot);
    col = mix(col, vec3(0.95, 0.97, 1.0), clamp(disc * shadowMask, 0.0, 1.0) * 0.96);

    // Crisp zenith stars
    float starCell = sin(dir.x * 192.0) * sin(dir.y * 221.0) * sin(dir.z * 203.0);
    float starMask = smoothstep(0.985, 0.996, starCell) * smoothstep(0.25, 0.68, h);
    col += vec3(0.86, 0.92, 1.0) * starMask * 0.62;

    // Soft atmospheric horizon mist seam blend so fogged distant water/ridges melt cleanly into the sunset dome
    float seamBlend = (1.0 - smoothstep(-0.02, 0.065, dir.y)) * (0.68 - 0.32 * sunAlign);
    col = mix(col, uFogColor, clamp(seamBlend, 0.0, 0.72));

    // Clamp the sky output so no NaN/Inf reaches the bloom/tone-mapping passes.
    gl_FragColor = vec4(clamp(col, 0.0, 16.0), 1.0);
  }
`;


function createSplatFallbackTexture(hex: string): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255
  ]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    return gl !== null;
  } catch {
    return false;
  }
}

function canUse2DCanvas(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

function createSoftParticleTexture(): THREE.CanvasTexture | null {
  if (!canUse2DCanvas()) return null;
  try {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return new THREE.CanvasTexture(canvas);
  } catch {
    return null;
  }
}

export interface WorldMonsterSpawnDef {
  spawnId: string;
  enemyId: string;
  x: number;
  z: number;
  /** Wander/roam radius around the home point (NavGrid tile picks). */
  radius: number;
  speed: number;
  phase: number;
}

/**
 * Starter-zone spawns. Goblins and field rats (the "giant rat" sightings) sit
 * outside the Oakhaven Keep curtain wall — clear of the stone walls and the
 * training-yard fence — in open ground spread around the keep. Pasture creatures
 * use a much larger wander radius so they are never stuck in narrow corners.
 */
export const MONSTER_SPAWNS: readonly WorldMonsterSpawnDef[] = [
  // Oakhaven Rural Farmstead fenced pens (relocated out of Oakhaven Keep courtyard/training yard)
  { spawnId: 'chicken_1', enemyId: 'chicken', x: -46.2, z: 5.5, radius: 4.0, speed: 0.72, phase: 0.2 },
  { spawnId: 'chicken_2', enemyId: 'chicken', x: -42.0, z: 5.4, radius: 4.0, speed: 0.78, phase: 1.5 },
  { spawnId: 'chicken_3', enemyId: 'chicken', x: -37.8, z: 5.5, radius: 4.0, speed: 0.74, phase: 2.9 },
  { spawnId: 'chicken_4', enemyId: 'chicken', x: -46.2, z: 11.4, radius: 4.0, speed: 0.8, phase: 4.1 },
  { spawnId: 'chicken_5', enemyId: 'chicken', x: -42.0, z: 11.8, radius: 4.0, speed: 0.76, phase: 0.8 },
  { spawnId: 'chicken_6', enemyId: 'chicken', x: -37.8, z: 11.4, radius: 4.0, speed: 0.73, phase: 3.4 },
  { spawnId: 'cow_1', enemyId: 'meadow_cow', x: -46.0, z: -10.2, radius: 4.0, speed: 0.42, phase: 0.6 },
  { spawnId: 'cow_2', enemyId: 'meadow_cow', x: -38.0, z: -10.4, radius: 4.0, speed: 0.38, phase: 2.2 },
  { spawnId: 'cow_3', enemyId: 'meadow_cow', x: -45.8, z: -3.2, radius: 4.0, speed: 0.4, phase: 3.7 },
  { spawnId: 'cow_4', enemyId: 'meadow_cow', x: -38.2, z: -3.2, radius: 4.0, speed: 0.41, phase: 1.3 },
  // Field rats / giant rats: open ground outside the keep, clear of walls & fence.
  { spawnId: 'rat_1', enemyId: 'field_rat', x: 18.0, z: -24.0, radius: 5.0, speed: 0.88, phase: 0.4 },
  { spawnId: 'rat_2', enemyId: 'field_rat', x: 30.0, z: 7.0, radius: 5.0, speed: 0.85, phase: 2.0 },
  { spawnId: 'rat_3', enemyId: 'field_rat', x: -29.0, z: 19.0, radius: 5.0, speed: 0.82, phase: 3.3 },
  { spawnId: 'rat_4', enemyId: 'field_rat', x: -29.0, z: -6.0, radius: 5.0, speed: 0.84, phase: 4.8 },
  // Goblins: open ground outside the keep, spread apart around the curtain wall.
  { spawnId: 'goblin_start_1', enemyId: 'goblin', x: 0.0, z: -25.0, radius: 6.0, speed: 0.68, phase: 1.1 },
  { spawnId: 'goblin_start_2', enemyId: 'goblin', x: 27.0, z: -7.0, radius: 6.0, speed: 0.65, phase: 2.8 },
  { spawnId: 'goblin_start_3', enemyId: 'goblin', x: 0.0, z: 22.0, radius: 6.0, speed: 0.64, phase: 4.4 },
  { spawnId: 'goblin_start_4', enemyId: 'goblin', x: -29.0, z: 7.0, radius: 6.0, speed: 0.67, phase: 1.9 },

  // South Zone: Saltmere Cove beach (non-aggressive Lv 3 Sandclaw Crabs + outer flank Corsairs)
  { spawnId: 'cove_crab_1', enemyId: 'coastal_crab', x: -11.5, z: 28.2, radius: 1.3, speed: 0.85, phase: 0.3 },
  { spawnId: 'cove_crab_2', enemyId: 'coastal_crab', x: 5.6, z: 28.6, radius: 1.1, speed: 0.9, phase: 2.4 },
  { spawnId: 'cove_crab_3', enemyId: 'coastal_crab', x: 13.8, z: 29.0, radius: 1.2, speed: 0.8, phase: 4.1 },
  { spawnId: 'cove_crab_4', enemyId: 'coastal_crab', x: -5.8, z: 27.4, radius: 1.1, speed: 0.86, phase: 5.0 },
  { spawnId: 'cove_pirate_1', enemyId: 'cove_pirate', x: -31.5, z: 26.5, radius: 1.1, speed: 0.72, phase: 1.5 },
  { spawnId: 'cove_pirate_2', enemyId: 'cove_pirate', x: 31.8, z: 26.0, radius: 1.1, speed: 0.75, phase: 3.7 },

  // Stepping-stone outer path / bridge approach enemies (Lv 6-9, aggressive with modest radius)
  { spawnId: 'young_wolf_1', enemyId: 'young_wolf', x: 28.5, z: -8.2, radius: 1.2, speed: 0.88, phase: 0.9 },
  { spawnId: 'young_wolf_2', enemyId: 'young_wolf', x: -27.5, z: -10.5, radius: 1.1, speed: 0.84, phase: 2.5 },
  { spawnId: 'road_highwayman_1', enemyId: 'road_highwayman', x: 34.5, z: -2.5, radius: 1.1, speed: 0.72, phase: 1.4 },
  { spawnId: 'road_highwayman_2', enemyId: 'road_highwayman', x: 43.2, z: -5.8, radius: 1.1, speed: 0.7, phase: 3.1 },
  { spawnId: 'coast_smuggler_1', enemyId: 'coast_smuggler', x: 27.5, z: 24.8, radius: 1.1, speed: 0.74, phase: 0.7 },
  { spawnId: 'coast_smuggler_2', enemyId: 'coast_smuggler', x: 64.5, z: 12.2, radius: 1.1, speed: 0.76, phase: 2.9 },

  // North Zone: Whisperwood & Ironcrag Ridge (homeZ < -17)
  { spawnId: 'north_goblin_raider_1', enemyId: 'goblin_raider', x: -6.5, z: -20.5, radius: 1.0, speed: 0.72, phase: 1.2 },
  { spawnId: 'north_wolf_1', enemyId: 'dire_wolf', x: -9.5, z: -22.5, radius: 1.1, speed: 0.92, phase: 0.5 },
  { spawnId: 'north_wolf_2', enemyId: 'dire_wolf', x: 8.8, z: -27.5, radius: 1.2, speed: 0.88, phase: 2.3 },
  { spawnId: 'north_skeleton_1', enemyId: 'skeleton_archer', x: -5.8, z: -34.0, radius: 1.0, speed: 0.58, phase: 1.4 },
  { spawnId: 'north_bandit_1', enemyId: 'highway_bandit', x: 6.8, z: -38.5, radius: 1.1, speed: 0.7, phase: 3.1 },
  { spawnId: 'north_cultist_1', enemyId: 'dark_cultist', x: -11.5, z: -43.5, radius: 0.95, speed: 0.52, phase: 4.6 },
  { spawnId: 'north_guard_1', enemyId: 'ironcrag_guard', x: 11.5, z: -48.0, radius: 0.9, speed: 0.62, phase: 0.9 },
  { spawnId: 'north_guard_2', enemyId: 'ironcrag_guard', x: -13.5, z: -53.5, radius: 0.95, speed: 0.6, phase: 2.9 },
  { spawnId: 'north_wraith_1', enemyId: 'frost_wraith', x: 9.8, z: -43.2, radius: 0.95, speed: 0.64, phase: 1.9 },
  { spawnId: 'north_golem_1', enemyId: 'adamant_golem', x: 4.5, z: -55.0, radius: 0.9, speed: 0.45, phase: 3.5 },

  // Silverbrook Valley mid-level wilderness camps (x in [28, 78])
  { spawnId: 'silverbrook_raider_1', enemyId: 'goblin_raider', x: 38.5, z: 11.5, radius: 1.1, speed: 0.72, phase: 0.6 },
  { spawnId: 'silverbrook_raider_2', enemyId: 'goblin_raider', x: 44.0, z: -13.5, radius: 1.0, speed: 0.7, phase: 2.4 },
  { spawnId: 'silverbrook_wolf_1', enemyId: 'dire_wolf', x: 65.5, z: -12.5, radius: 1.2, speed: 0.88, phase: 1.7 },
  { spawnId: 'silverbrook_skeleton_1', enemyId: 'skeleton_archer', x: 68.0, z: -4.2, radius: 1.0, speed: 0.6, phase: 3.4 },
  { spawnId: 'silverbrook_bandit_1', enemyId: 'highway_bandit', x: 72.5, z: 14.5, radius: 1.1, speed: 0.72, phase: 4.2 }
];

/**
 * Level-scaled respawn timers (seconds):
 *   low-level  ~15s (25 ticks), mid-level ~30s, higher-level ~50s.
 * Defeated monsters respawn at their home coordinates after this delay,
 * never where they died.
 */
function respawnSecondsForLevel(combatLevel: number): number {
  if (combatLevel < 10) return 15;
  if (combatLevel < 25) return 32;
  return 52;
}

/**
 * Logical walk/chase speeds per creature type so speeds are not uniform.
 * Agile beasts move faster; standard humanoids move at a normal pace;
 * heavy/armored foes move noticeably slower.
 */
export const MONSTER_SPEED_BY_ID: Record<string, number> = {
  // Agile beasts — faster
  field_rat: 1.05,
  young_wolf: 1.05,
  dire_wolf: 1.0,
  // Standard humanoids — normal pace
  chicken: 0.8,
  goblin: 0.72,
  goblin_raider: 0.72,
  road_highwayman: 0.72,
  coast_smuggler: 0.74,
  highway_bandit: 0.72,
  cove_pirate: 0.72,
  coastal_crab: 0.85,
  meadow_cow: 0.4,
  dark_cultist: 0.55,
  ironcrag_guard: 0.62,
  // Heavy / armored — noticeably slower
  skeleton_archer: 0.5,
  adamant_golem: 0.45,
};

export function monsterSpeedFor(enemyId: string, fallback: number): number {
  return MONSTER_SPEED_BY_ID[enemyId] ?? fallback;
}

/**
 * Chase speed (world units per second) applied in the live monster update
 * loop. Scales with the creature's per-type speed but stays inside a fixed
 * band so no enemy can outrun or crawl past reasonable bounds.
 */
const CHASE_SPEED_BASE = 3.4;
const CHASE_SPEED_MIN = 3.4;
const CHASE_SPEED_MAX = 3.9;

export function chaseSpeedFor(monsterSpeed: number): number {
  return Math.max(CHASE_SPEED_MIN, Math.min(CHASE_SPEED_MAX, CHASE_SPEED_BASE + monsterSpeed * 0.45));
}

interface WorldMonsterInstance {
  spawnId: string;
  enemyId: string;
  name: string;
  combatLevel: number;
  rig: ArticulatedMonsterRig;
  homeX: number;
  homeZ: number;
  radius: number;
  speed: number;
  phase: number;
  movePhase: number;
  attackPulse: number;
  isDead: boolean;
  curX: number;
  curZ: number;
  aiState: 'idle' | 'chasing' | 'returning';
  leashRadius: number;
  /** Spawn generation, incremented on every respawn so the instance identity
   *  changes between lives. Stale combat-target / aggro / retaliation
   *  references from a previous life can never match the new one. */
  spawnGeneration: number;
  /** Unique instance id for this life; equals spawnId for the first life and
   *  `${spawnId}:gen<N>` after each respawn. */
  instanceId: string;
  /** Current NavGrid A* waypoint route (cell centres), or null. */
  navPath: NavWaypoint[] | null;
  /** Index into navPath of the next waypoint to reach. */
  navPathIdx: number;
  /** Seconds until the next chase repath (chasing only). */
  navRepath: number;
  /** Seconds to stay settled at home after returning before wandering again. */
  idleSettleTimer: number;
  /** Seconds remaining until this dead monster respawns at home (-1 when not pending). */
  respawnTimer: number;
  /** Previous frame position, used to detect teleports/respawns and repath. */
  lastX: number;
  lastZ: number;
}

interface AmbientNpcInstance {
  id: string;
  rig: ArticulatedNpcRig;
  homeX: number;
  homeZ: number;
  curX: number;
  curZ: number;
  speed: number;
  radius: number;
  phase: number;
  /** Whether this NPC is currently in conversation (pauses wandering). */
  talking: boolean;
  /** Current NavGrid A* waypoint route (cell centres), or null. */
  navPath: NavWaypoint[] | null;
  /** Index into navPath of the next waypoint to reach. */
  navPathIdx: number;
}

interface GroundLootVisual {
  lootId: number;
  itemId: string;
  quantity: number;
  mesh: THREE.Group;
  x: number;
  z: number;
  bobPhase: number;
}

export type SpellElement = 'fireball' | 'water_bolt' | 'earth_shard' | 'wind_blast';
export type MeleeSwingStyle = 'overhead' | 'horizontal' | 'thrust';

export const SPELL_ELEMENT_ORDER: readonly SpellElement[] = [
  'fireball',
  'water_bolt',
  'earth_shard',
  'wind_blast'
];

export const SPELL_ELEMENT_PALETTES: Record<
  SpellElement,
  { primary: string; core: string; ring: string; trail: string; arcHeight: number; duration: number; spinSpeed: number }
> = {
  fireball: {
    primary: '#f97316',
    core: '#fef08a',
    ring: '#fb923c',
    trail: '#fb923c',
    arcHeight: 0.28,
    duration: 0.34,
    spinSpeed: 9.0
  },
  water_bolt: {
    primary: '#0ea5e9',
    core: '#e0f2fe',
    ring: '#38bdf8',
    trail: '#38bdf8',
    arcHeight: 0.2,
    duration: 0.31,
    spinSpeed: 10.5
  },
  earth_shard: {
    primary: '#84a94c',
    core: '#fde68a',
    ring: '#b45309',
    trail: '#d97706',
    arcHeight: 0.36,
    duration: 0.36,
    spinSpeed: 6.5
  },
  wind_blast: {
    primary: '#2dd4bf',
    core: '#f0fdfa',
    ring: '#99f6e4',
    trail: '#5eead4',
    arcHeight: 0.16,
    duration: 0.29,
    spinSpeed: 14.0
  }
};

export function isMagicCastActive(
  combatStyle: CombatStyle | null | undefined,
  weaponKind?: 'melee' | 'bow' | 'staff' | 'unarmed' | null,
  eventMeta?: { spellId?: string | null; style?: string | null; attackType?: string | null }
): boolean {
  if (eventMeta?.attackType === 'magic') return true;
  if (eventMeta?.style === 'magic_autocast') return true;
  if (eventMeta?.spellId) return true;
  if (combatStyle === 'magic_autocast') return true;
  if (weaponKind === 'staff') return true;
  return false;
}

export function resolveSpellElement(
  weaponItemId: string | null | undefined,
  cycleIndex: number,
  selectedSpell?: string | null
): SpellElement {
  const spellLower = (selectedSpell ?? '').toLowerCase();
  if (spellLower.includes('wind') || spellLower.includes('air') || spellLower.includes('gale')) {
    return 'wind_blast';
  }
  if (spellLower.includes('water') || spellLower.includes('ice') || spellLower.includes('frost')) {
    return 'water_bolt';
  }
  if (spellLower.includes('earth') || spellLower.includes('nature') || spellLower.includes('stone')) {
    return 'earth_shard';
  }
  if (
    spellLower.includes('fire') ||
    spellLower.includes('flame') ||
    spellLower.includes('ember') ||
    spellLower.includes('eldorian') ||
    spellLower.includes('surge')
  ) {
    return 'fireball';
  }
  const lower = (weaponItemId ?? '').toLowerCase();
  if (lower.includes('fire') || lower.includes('flame') || lower.includes('ember') || lower.includes('eldorian')) {
    return 'fireball';
  }
  if (lower.includes('water') || lower.includes('ice') || lower.includes('frost') || lower.includes('apprentice')) {
    return 'water_bolt';
  }
  if (lower.includes('earth') || lower.includes('nature') || lower.includes('stone') || lower.includes('moss')) {
    return 'earth_shard';
  }
  if (lower.includes('wind') || lower.includes('air') || lower.includes('gale') || lower.includes('runic')) {
    return 'wind_blast';
  }
  const idx = ((Math.floor(cycleIndex) % 4) + 4) % 4;
  return SPELL_ELEMENT_ORDER[idx];
}

/** Builds a luminous elemental arcane circle grounded beneath the casting player's feet. */
export function createCastRuneRingMesh(element: SpellElement): THREE.Group {
  const pal = SPELL_ELEMENT_PALETTES[element];
  const group = new THREE.Group();
  group.name = 'castRuneRing';
  group.userData.vfx = 'cast_rune_ring';
  group.userData.spellElement = element;
  group.raycast = () => {};

  const outerMat = new THREE.MeshBasicMaterial({
    color: pal.primary,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: pal.core,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: pal.ring,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.08, 36), outerMat);
  outerRing.rotation.x = -Math.PI * 0.5;
  outerRing.renderOrder = 6;

  const fillDisc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 28), fillMat);
  fillDisc.rotation.x = -Math.PI * 0.5;
  fillDisc.position.y = -0.005;
  fillDisc.renderOrder = 5;

  const innerGroup = new THREE.Group();
  innerGroup.name = 'castRuneInner';
  innerGroup.rotation.x = -Math.PI * 0.5;
  innerGroup.position.y = 0.006;

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.64, 28), innerMat);
  innerRing.renderOrder = 6;
  innerGroup.add(innerRing);

  const runeGeo = new THREE.OctahedronGeometry(0.065, 0);
  const tickGeo = new THREE.PlaneGeometry(0.055, 0.34);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rune = new THREE.Mesh(runeGeo, innerMat);
    rune.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.02);
    rune.scale.set(0.85, 1.15, 0.5);
    rune.renderOrder = 6;
    innerGroup.add(rune);

    const tick = new THREE.Mesh(tickGeo, outerMat);
    tick.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.005);
    tick.rotation.z = a + Math.PI * 0.5;
    tick.renderOrder = 6;
    innerGroup.add(tick);
  }

  group.add(fillDisc, outerRing, innerGroup);
  group.userData.innerRing = innerGroup;
  group.userData.materials = [outerMat, innerMat, fillMat];
  return group;
}

/** Retints an existing ground castRuneRing mesh to match the active spell element palette. */
export function tintCastRuneRingMesh(ring: THREE.Group, element: SpellElement): void {
  const pal = SPELL_ELEMENT_PALETTES[element];
  ring.userData.spellElement = element;
  const mats = ring.userData.materials as THREE.MeshBasicMaterial[] | undefined;
  if (!mats) return;
  mats[0].color.set(pal.primary);
  mats[1].color.set(pal.core);
  mats[2].color.set(pal.ring);
}

function disposeMeshTreeSafe(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) mats.add(m);
      } else if (obj.material) {
        mats.add(obj.material);
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

/** Builds a sculpted flying arrow oriented along +Z with broadhead tip, 3 fletching fins, and wispy trail. */
export function buildArrowProjectileMesh(): { group: THREE.Group; trail: MagicTrailEffect } {
  const group = new THREE.Group();
  group.name = 'projectile_arrow';
  group.userData.vfx = 'arrow_projectile';

  const shaftMat = new THREE.MeshBasicMaterial({ color: '#8f5a2c' });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 6), shaftMat);
  shaft.rotation.x = Math.PI / 2;

  const ferruleMat = new THREE.MeshBasicMaterial({ color: '#eab308' });
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.055, 6), ferruleMat);
  ferrule.rotation.x = Math.PI / 2;
  ferrule.position.z = 0.34;

  const tipMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 4), tipMat);
  tip.rotation.x = Math.PI / 2;
  tip.scale.set(1.1, 1.0, 0.48);
  tip.position.z = 0.46;

  // Three feathered tail fletching fins spaced 120° around the shaft rear
  const fletchGeo = new THREE.PlaneGeometry(0.14, 0.055);
  const fletchMat = new THREE.MeshBasicMaterial({
    color: '#f8fafc',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92
  });
  const fletchGroup = new THREE.Group();
  fletchGroup.name = 'arrow_fletching';
  fletchGroup.position.z = -0.3;
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(fletchGeo, fletchMat);
    const angle = (i / 3) * Math.PI * 2;
    fin.rotation.order = 'ZYX';
    fin.rotation.y = Math.PI / 2;
    fin.rotation.z = angle - Math.PI / 2;
    fin.position.set(Math.cos(angle) * 0.032, Math.sin(angle) * 0.032, 0);
    fletchGroup.add(fin);
  }

  group.add(shaft, ferrule, tip, fletchGroup);
  const trail = createMagicProjectileTrail({
    color: '#cbd5e1',
    coreColor: '#ffffff',
    segments: 10,
    width: 0.08
  });
  trail.group.name = 'arrowFletchingTrail';
  trail.group.userData.vfx = 'arrow_fletching_trail';
  return { group, trail };
}

/** Builds a distinct elemental spell projectile (fireball, water_bolt, earth_shard, wind_blast) + trail. */
export function buildSpellProjectileMesh(element: SpellElement): {
  group: THREE.Group;
  trail: MagicTrailEffect;
} {
  const pal = SPELL_ELEMENT_PALETTES[element];
  const group = new THREE.Group();
  group.name = `projectile_spell_${element}`;
  group.userData.vfx = 'spell_projectile';
  group.userData.spellElement = element;

  const coreMat = new THREE.MeshBasicMaterial({ color: pal.core });
  const primaryMat = new THREE.MeshBasicMaterial({
    color: pal.primary,
    transparent: true,
    opacity: 0.85,
    blending: element === 'earth_shard' ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: element === 'earth_shard'
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.ring,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  if (element === 'fireball') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), coreMat);
    const flare = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), primaryMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.024, 6, 18), ringMat);
    ring.rotation.x = Math.PI * 0.42;
    ring.userData.spinAxis = 'z';
    group.add(core, flare, ring);
  } else if (element === 'water_bolt') {
    const lance = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.56, 8), primaryMat);
    lance.rotation.x = Math.PI / 2;
    lance.position.z = 0.08;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), coreMat);
    bulb.position.z = -0.14;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 16), ringMat);
    ring.position.z = -0.04;
    ring.userData.spinAxis = 'z';
    group.add(lance, bulb, ring);
  } else if (element === 'earth_shard') {
    const spikeMat = new THREE.MeshBasicMaterial({ color: '#6b705c' });
    const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), spikeMat);
    spike.scale.set(0.85, 0.85, 2.05);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), primaryMat);
    crystal.scale.set(0.9, 0.9, 1.5);
    crystal.position.z = 0.08;
    const chipGeo = new THREE.TetrahedronGeometry(0.065, 0);
    for (let i = 0; i < 2; i++) {
      const chip = new THREE.Mesh(chipGeo, coreMat);
      chip.position.set(i === 0 ? 0.2 : -0.2, i === 0 ? 0.1 : -0.08, -0.08);
      chip.userData.spinAxis = 'y';
      group.add(chip);
    }
    group.add(spike, crystal);
  } else {
    // wind_blast: swirling jade-silver crescent cyclone orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), coreMat);
    const outerBand = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 20), ringMat);
    outerBand.rotation.set(Math.PI * 0.48, 0.35, 0);
    outerBand.userData.spinAxis = 'z';
    const innerBand = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.015, 6, 18), primaryMat);
    innerBand.rotation.set(Math.PI * 0.22, -0.45, 0.5);
    innerBand.userData.spinAxis = 'y';
    group.add(orb, outerBand, innerBand);
  }

  const trail = createMagicProjectileTrail({
    color: pal.trail,
    coreColor: pal.core,
    segments: 12,
    width: element === 'fireball' ? 0.28 : 0.22
  });
  trail.group.userData.spellElement = element;
  return { group, trail };
}

export interface SpellImpactBurst {
  group: THREE.Group;
  update: (dt: number) => boolean;
  dispose: () => void;
  progress: () => number;
}

/** Spawns an expanding elemental shock ring + radial drifting glowing shard/ember/droplet particles. */
export function createSpellImpactBurst(
  element: SpellElement,
  position: THREE.Vector3
): SpellImpactBurst {
  const pal = SPELL_ELEMENT_PALETTES[element];
  const group = new THREE.Group();
  group.name = `spellImpactBurst_${element}`;
  group.userData.vfx = 'spell_impact_burst';
  group.userData.spellElement = element;
  group.position.copy(position);
  group.raycast = () => {};

  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.ring,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.28, 22), ringMat);
  shockRing.rotation.x = -Math.PI * 0.5;
  shockRing.renderOrder = 7;

  const vertRingMat = ringMat.clone();
  const vertRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.22, 20), vertRingMat);
  vertRing.rotation.x = -0.35;
  vertRing.renderOrder = 7;
  group.add(shockRing, vertRing);

  const partGeo =
    element === 'earth_shard'
      ? new THREE.TetrahedronGeometry(0.085, 0)
      : element === 'water_bolt'
        ? new THREE.SphereGeometry(0.068, 8, 6)
        : new THREE.OctahedronGeometry(0.075, 0);
  const partMat = new THREE.MeshBasicMaterial({
    color: pal.core,
    transparent: true,
    opacity: 0.95,
    blending: element === 'earth_shard' ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: false
  });

  const particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; rot: THREE.Vector3 }> = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const speed = 1.65 + (i % 3) * 0.55;
    const vy =
      element === 'fireball' || element === 'wind_blast'
        ? 1.15 + (i % 4) * 0.35
        : 0.9 + (i % 3) * 0.4;
    const mesh = new THREE.Mesh(partGeo, partMat);
    mesh.renderOrder = 7;
    group.add(mesh);
    particles.push({
      mesh,
      vel: new THREE.Vector3(Math.cos(a) * speed, vy, Math.sin(a) * speed),
      rot: new THREE.Vector3(2.8 + i * 0.3, 3.6 - i * 0.2, 1.9)
    });
  }

  const duration = 0.44;
  let elapsed = 0;
  let disposed = false;

  return {
    group,
    progress: () => Math.min(1, elapsed / duration),
    update: (dt: number): boolean => {
      if (disposed) return false;
      elapsed += Math.max(0, dt);
      const t = Math.min(1, elapsed / duration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const fade = 1 - t;

      shockRing.scale.setScalar(0.5 + easeOut * 3.1);
      ringMat.opacity = 0.9 * fade;

      vertRing.scale.setScalar(0.45 + easeOut * 2.5);
      vertRingMat.opacity = 0.72 * fade * fade;

      const gravity = element === 'water_bolt' || element === 'earth_shard' ? 4.2 : 0.6;
      for (const p of particles) {
        p.mesh.position.set(
          p.vel.x * easeOut * 0.52,
          p.vel.y * easeOut * 0.48 - 0.5 * gravity * t * t * 0.5,
          p.vel.z * easeOut * 0.52
        );
        p.mesh.rotation.x += p.rot.x * dt;
        p.mesh.rotation.y += p.rot.y * dt;
        p.mesh.scale.setScalar(Math.max(0.05, fade * (element === 'wind_blast' ? 1.15 : 1.0)));
      }
      partMat.opacity = fade;
      return t < 1;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      disposeMeshTreeSafe(group);
    }
  };
}

export interface OrientedMeleeSlashArcOptions {
  itemId?: string | null;
  origin: THREE.Vector3;
  facingYaw: number;
  swingStyle: MeleeSwingStyle;
  radius?: number;
  duration?: number;
}

/**
 * Creates a melee weapon-trail slash arc dynamically oriented to match the EXACT swing plane:
 * - overhead: vertical crescent slicing top-to-bottom along facingYaw
 * - horizontal: sweeping horizontal crescent across the chest
 * - thrust: piercing forward lance/cone streak along facingYaw
 */
export function createOrientedMeleeSlashArc(
  options: OrientedMeleeSlashArcOptions
): SlashArcEffect {
  const { swingStyle } = options;

  if (swingStyle === 'thrust') {
    const tier = resolveGearTier(options.itemId);
    const duration = Math.max(0.08, options.duration ?? 0.22);
    const length = options.radius ?? 1.85;

    const geo = new THREE.ConeGeometry(0.28, length, 10, 1, true);
    // Point cone tip along +Z away from player
    geo.rotateX(Math.PI * 0.5);
    geo.translate(0, 0, length * 0.55);

    const mat = new THREE.MeshBasicMaterial({
      color: tier.slashCore,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'meleeSlashArc';
    mesh.userData.vfx = 'melee_slash_arc';
    mesh.userData.swingStyle = 'thrust';
    mesh.userData.gearTier = tier.key;
    mesh.position.set(options.origin.x, options.origin.y + 1.05, options.origin.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = options.facingYaw;
    mesh.renderOrder = 6;
    mesh.raycast = () => {};

    let elapsed = 0;
    let disposed = false;
    return {
      mesh,
      progress: () => Math.min(1, elapsed / duration),
      update: (dt: number): boolean => {
        if (disposed) return false;
        elapsed += Math.max(0, dt);
        const t = Math.min(1, elapsed / duration);
        const stretch = 0.55 + Math.sin(t * Math.PI * 0.85) * 0.85;
        const pinch = Math.max(0.18, 1 - t * 0.65);
        mesh.scale.set(pinch, pinch, stretch);
        mat.opacity = Math.sin(t * Math.PI * 0.9) * (1 - t * 0.45);
        return t < 1;
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        geo.dispose();
        mat.dispose();
      }
    };
  }

  const base = createMeleeSlashArc(options);
  base.mesh.userData.swingStyle = swingStyle;

  if (swingStyle === 'overhead') {
    const baseYaw = options.facingYaw - Math.PI * 0.5;
    base.mesh.rotation.order = 'YXZ';
    base.mesh.rotation.y = baseYaw;
    base.mesh.rotation.x = 0;
    base.mesh.rotation.z = Math.PI * 0.5;
    const origUpdate = base.update;
    return {
      mesh: base.mesh,
      progress: base.progress,
      dispose: base.dispose,
      update: (dt: number): boolean => {
        const alive = origUpdate(dt);
        const t = base.progress();
        // Keep vertical chop plane locked to facingYaw and sweep downward from overhead
        base.mesh.rotation.order = 'YXZ';
        base.mesh.rotation.y = baseYaw;
        base.mesh.rotation.x = THREE.MathUtils.lerp(-0.95, 0.82, t);
        base.mesh.rotation.z = Math.PI * 0.5;
        base.mesh.position.y = options.origin.y + THREE.MathUtils.lerp(1.52, 0.92, t);
        return alive;
      }
    };
  }

  return base;
}

interface ProjectileAnim {
  kind: 'arrow' | 'spell';
  element?: SpellElement;
  mesh: THREE.Object3D;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  magicTrail?: MagicTrailEffect;
}

interface PendingProjectile {
  kind: 'arrow' | 'spell';
  element?: SpellElement;
  start: THREE.Vector3;
  end: THREE.Vector3;
  targetSpawnId: string | null;
  delay: number;
  elapsed: number;
}

interface QuestMarkerEntry {
  questId: string;
  marker: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  baseY: number;
  secondaryForVeylan?: boolean;
}

interface HaloEntry {
  sprite: THREE.Sprite;
  baseScale: number;
  phase: number;
}

const DEFAULT_IDLE_LOOK = new THREE.Vector3(0, 1.5, 0);
const DEFAULT_IDLE_PLAYER_POS = new THREE.Vector3(0, 0, 4.4);

export function getRecommendedPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  const raw = window.devicePixelRatio || 1;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isMobileViewport = Math.min(window.innerWidth || 1024, window.innerHeight || 768) < 768;
  const hasTouch =
    typeof navigator !== 'undefined' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 0;
  const isMobileOrTouch = isCoarsePointer || (hasTouch && isMobileViewport);
  return Math.min(raw, isMobileOrTouch ? 1.5 : 2);
}

export class SceneShell {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly hasWebGL: boolean;
  public readonly worldCollision: WorldCollisionSystem;
  public onInteract?: (interaction: SceneInteraction) => void;
  public onHoverChange?: (label: string | null) => void;
  public onZoomChange?: (distance: number) => void;
  public onEnemyPursuitChange?: (
    spawnId: string,
    enemyId: string,
    aggroed: boolean,
    inAttackRange: boolean
  ) => void;
  public onEnemyLeash?: (spawnId: string) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private contextLost = false;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;
  private fallbackEl: HTMLElement | null = null;
  /** Set when the WebGL context is lost; cleared on restore. */
  private webglContextLost = false;
  /** Temporary debug toggle: bypass EffectComposer and render straight to renderer. */
  private forceDirectRenderer = false;
  private hitsplatMgr: HitsplatManager;
  private textures: ProceduralTextureLibrary;
  private waterMesh: WaterMesh | null = null;
  private oceanWaterMesh: WaterMesh | null = null;
  private riverWaterMesh: WaterMesh | null = null;
  private eastHarborWaterMesh: WaterMesh | null = null;
  private fountainWaterMesh: WaterMesh | null = null;
  private dawnportFountainWaterMesh: WaterMesh | null = null;
  private lodestoneCrystal: THREE.Mesh | null = null;
  private lighthouseBeacon: THREE.Group | null = null;
  private worldEdgeMountains: THREE.Group | null = null;
  private dawnportLighthouseGroup: THREE.Group | null = null;
  private dawnportLighthouseBeacon: THREE.Group | null = null;
  private dawnportLighthouseBeamMats: THREE.ShaderMaterial[] = [];
  private harborBobVessels: Array<{
    obj: THREE.Object3D;
    baseY: number;
    phase: number;
    ampY: number;
    ampRoll: number;
    ampPitch: number;
  }> = [];
  private skyMat: THREE.ShaderMaterial | null = null;
  private sunbeamMeshes: THREE.Mesh[] = [];
  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private windTimeUniform = { value: 0 };
  public oakhavenCellar: OakhavenCellarInstance | null = null;

  // Scene entities
  private playerRig!: ArticulatedPlayerRig;
  private playerGroup!: THREE.Group;
  private npcRigs: ArticulatedNpcRig[] = [];
  private ambientNpcs: AmbientNpcInstance[] = [];
  private monsters: WorldMonsterInstance[] = [];
  private monsterMap = new Map<string, WorldMonsterInstance>();
  private lastPursuitSync = new Map<string, string>();
  private questMarkers: QuestMarkerEntry[] = [];
  private rippleRings: THREE.Mesh[] = [];
  private projectiles: ProjectileAnim[] = [];
  private slashArcs: SlashArcEffect[] = [];
  private spellBursts: SpellImpactBurst[] = [];
  private lawnWildflowerMesh: THREE.InstancedMesh | null = null;
  private phase4Props: THREE.Object3D[] = [];
  private grassMesh: THREE.InstancedMesh | null = null;
  private wildflowerMesh: THREE.InstancedMesh | null = null;
  private fernMesh: THREE.InstancedMesh | null = null;
  private grassClusterMesh: THREE.InstancedMesh | null = null;
  private aoSkirtMeshes: THREE.Mesh[] = [];
  private splatFallbackTextures: THREE.Texture[] = [];
  private treeAnchorPositions: Array<[number, number, number]> = [];
  private boulderAnchorPositions: Array<[number, number, number]> = [];
  /** Tagged occludable prop/canopy sub-meshes (tree canopies, large props). Only
   *  these individual sub-meshes may be hidden by camera occlusion; shared
   *  parent groups and world rendering are never touched. */
  private occludableMeshes: THREE.Mesh[] = [];
  private grassKeepouts: GrassKeepout[] = [];
  private lootVisuals = new Map<number, GroundLootVisual>();
  private lastDeadMonsterPos: { x: number; z: number } | null = null;
  /** The latest GameState synced from the engine, used to reset world-enemy aggro on respawn. */
  private gameState?: GameState;

  // Lightweight grounded contact shadows (shared radial-gradient disc, no shadow maps)
  private contactShadows!: ContactShadowManager;

  public get contactShadowCount(): number {
    return this.contactShadows.count();
  }

  // Target & Hover state
  private targetedSpawnId: string | null = null;
  private hoveredSpawnId: string | null = null;
  private currentCombatStyle: CombatStyle = 'accurate';
  private lastSyncedEquipment: GameState['equipment'] | null = null;
  private playerCombatLevel = 3;
  private runEnabled = true;
  private playerAttackPulse = 0;
  private playerAttackDuration = 0.36;
  private playerAttackKind: 'melee' | 'bow' | 'staff' = 'melee';
  private playerCastElement: SpellElement = 'wind_blast';
  private castRuneRing: THREE.Group | null = null;
  private pendingProjectiles: PendingProjectile[] = [];
  private meleeSwingCounter = 0;
  private activeSwingVariant = 0;
  private spellCycleCounter = 0;
  private activeCastElementColor = SPELL_ELEMENT_PALETTES.fireball.primary;

  // Overhead Monster Tag Sprite
  private tagSprite: THREE.Sprite | null = null;
  private tagCanvas: HTMLCanvasElement | null = null;
  private tagCtx: CanvasRenderingContext2D | null = null;
  private tagTexture: THREE.CanvasTexture | null = null;
  private lastTagKey = '';

  // Dynamic lights, halos & emissives
  private hearthLight!: THREE.PointLight;
  private forgeLight!: THREE.PointLight;
  private gateTorchLight!: THREE.PointLight;
  private sideTorchLights: THREE.PointLight[] = [];
  private guildWindowLight!: THREE.PointLight;
  private dockLanternLight!: THREE.PointLight;
  private shrineCrystalLight!: THREE.PointLight;
  /** Sun directional light; used to sanity-check the shadow frustum each frame so
   *  it never blacks out the frame when geometry approaches the camera. */
  private sunLight: THREE.DirectionalLight | null = null;
  private hearthFlames: THREE.Mesh[] = [];
  private torchFlames: THREE.Object3D[] = [];
  private lanternGroups: THREE.Object3D[] = [];
  private lanternPositions: THREE.Vector3[] = [];
  private glowHalos: HaloEntry[] = [];
  private crystalMesh!: THREE.Mesh;
  private shrineAuraRing!: THREE.Mesh;

  private particleTexture: THREE.CanvasTexture | null = null;

  // Interactive world meshes
  private groundMesh!: THREE.Mesh;
  private groundColorBox: THREE.Box3 | null = null;
  private terrainEdges!: TerrainEdgeBlender;
  private interactiveObjects: { object: THREE.Object3D; interaction: SceneInteraction }[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoveredLabel: string | null = null;

  // Destination ring (gold) & Target ring (OSRS red)
  private destRing!: THREE.Mesh;
  private destRingTimer = 999;
  private targetRing!: THREE.Group;

  // Smooth Damped Spherical Follow Camera State (2.2 - 14.0 zoom range, 28° cinematic default)
  private orbitYaw = 0.08;
  private orbitPitch = DEFAULT_CAMERA_PITCH;
  private orbitDistance = DEFAULT_CAMERA_DISTANCE;
  private targetYaw = 0.08;
  private targetPitch = DEFAULT_CAMERA_PITCH;
  private targetDistance = DEFAULT_CAMERA_DISTANCE;
  private focusMode: CameraFocusMode = 'gameplay';
  private focusNpcId: string | null = null;
  /** NPC currently turning toward its dialogue facing angle (smoothed in render). */
  private dialogueNpcTurn: { id: string; targetYaw: number } | null = null;
  private savedGameplayCamera: { yaw: number; pitch: number; distance: number } | null = null;
  private savedOverworldCamera: { yaw: number; pitch: number; distance: number } | null = null;
  private currentLookAt = DEFAULT_IDLE_LOOK.clone();
  private targetLookAt = DEFAULT_IDLE_LOOK.clone();
  private activePointers = new Map<number, { x: number; y: number }>();
  private isPinching = false;
  private lastPinchDist = 0;
  private touchPinchActive = false;
  private lastTouchPinchDist = 0;
  private touchLongPressStart: { x: number; y: number } | null = null;
  private isPointerDown = false;
  private isDragging = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // OSRS Choose Option Context Menu
  private contextMenuEl: HTMLElement | null = null;
  private longPressTimer: ReturnType<typeof setTimeout> | null = null;
  private longPressTriggered = false;
  private onDocPointerDown: ((e: PointerEvent) => void) | null = null;

  // Player Navigation & Waypoint Routing
  private isPlayerWalking = false;
  private playerTargetPos = DEFAULT_IDLE_PLAYER_POS.clone();
  private moveWaypoints: THREE.Vector3[] = [];
  private pendingInteraction: SceneInteraction | null = null;
  private pendingTargetSpawnId: string | null = null;
  private walkTime = 0;

  // Total deaths as of the last syncState. Used to detect a death respawn
  // (engine increments totalDeaths exactly when the player is knocked out and
  // resurrected at Oakhaven Keep) even though state.playerX/Z are not moved by
  // the death handler.
  private lastSyncedTotalDeaths: number | null = null;

  /** Unified navigation grid, baked once the full world collision is registered. */
  private navGrid: NavGrid | null = null;

  // Animation & lifecycle state
  private currentStationKey = 'idle';
  private animTime = 0;
  private lastEventId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private windowResizeHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pageshowHandler: (() => void) | null = null;
  private focusHandler: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    onInteract?: (interaction: SceneInteraction) => void,
    options?: SceneShellOptions
  ) {
    this.container = container;
    this.onInteract = onInteract;
    this.onHoverChange = options?.onHoverChange;
    this.onZoomChange = options?.onZoomChange;
    this.onEnemyPursuitChange = options?.onEnemyPursuitChange;
    this.onEnemyLeash = options?.onEnemyLeash;
    this.scene = new THREE.Scene();
    this.textures = createProceduralTextures();

    // Twilight Princess & FFX mood fog
    this.scene.background = new THREE.Color(FOG_COLOR_HEX);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR_HEX, FOG_DENSITY);

    const width = container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = container.clientHeight || DEFAULT_STAGE_HEIGHT;
    const aspect = height > 0 ? width / height : DEFAULT_ASPECT;

    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.1, 950);
    const initialLook = this.computeDesiredLookAt(this.orbitDistance);
    this.currentLookAt.copy(initialLook);
    this.targetLookAt.copy(initialLook);
    const initialCam = this.computeSafeCameraPos(
      initialLook,
      this.orbitYaw,
      this.orbitPitch,
      this.orbitDistance
    );
    this.camera.position.copy(initialCam);
    this.camera.lookAt(initialLook);

// Twilight dusk lighting: a low, warm sun with restrained hemisphere/ambient
    // fill so cobblestone no longer blows out while lanterns stay the warmest,
    // brightest points in the scene. (Preserves groundColor '#2a2045' and
    // sunLight color '#ffbe6b' contracts checked by twilight_overhaul.test.ts.)
    const hemi = new THREE.HemisphereLight('#dce7f7', '#2a2045', 2.2);
    this.scene.add(hemi);

    // Warm ambient fill lifting shadowed silhouettes without washing out stone
    const ambientDaylight = new THREE.AmbientLight('#ffe8c4', 0.55);
    this.scene.add(ambientDaylight);

    this.sunLight = new THREE.DirectionalLight('#ffbe6b', 0.95);
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(32);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.radius = 2.6;
    this.sunLight.shadow.camera.left = -26;
    this.sunLight.shadow.camera.right = 26;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -26;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 78;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.sanitizeCameraPlanes();

const rimLight = new THREE.DirectionalLight('#ffe4b8', 0.9);
    rimLight.position.set(-16, 12, -10);
    this.scene.add(rimLight);

    // Soft courtyard fill keeping north keep masonry & creatures clearly legible
    // without the harsh sunlit glare
    const courtyardFill = new THREE.DirectionalLight('#f2e2c6', 1.05);
    courtyardFill.position.set(-12, 14, 14);
    this.scene.add(courtyardFill);

    // Warm flickering point lights
    this.hearthLight = new THREE.PointLight('#ff9b3d', 3.8, 15);
    this.hearthLight.position.set(0, 1.55, 0);
    this.scene.add(this.hearthLight);

    this.forgeLight = new THREE.PointLight('#ff6e24', 3.6, 13);
    this.forgeLight.position.set(4.8, 1.45, 1.45);
    this.scene.add(this.forgeLight);

    this.gateTorchLight = new THREE.PointLight('#ff9b3d', 3.4, 14);
    this.gateTorchLight.position.set(0, 2.75, -6.25);
    this.scene.add(this.gateTorchLight);

    this.guildWindowLight = new THREE.PointLight('#ffaa42', 2.5, 11);
    this.guildWindowLight.position.set(-6.3, 1.85, -4.5);
    this.scene.add(this.guildWindowLight);

    this.dockLanternLight = new THREE.PointLight('#f5bc62', 2.8, 11);
    this.dockLanternLight.position.set(-1.7, 1.65, 3.0);
    this.scene.add(this.dockLanternLight);

    this.shrineCrystalLight = new THREE.PointLight('#5ce1ff', 3.0, 11.5);
    this.shrineCrystalLight.position.set(-6.2, 2.0, 11.2);
    this.scene.add(this.shrineCrystalLight);

    this.worldCollision = new WorldCollisionSystem({
      minX: WORLD_MIN_X,
      maxX: WORLD_MAX_X,
      minZ: WORLD_MIN_Z,
      maxZ: WORLD_MAX_Z,
      isTerrainWater: (x: number, z: number) => {
        const y = getTerrainHeight(x, z);
        // Saltmere Cove ocean plane sits at y = -0.18 starting at z = 31.5 (scoped to |x| <= 68)
        if (Math.abs(x) <= 68 && z > 31.2 && y <= -0.13) return true;
        // Silverbrook River channel (x ≈ 54) — off-bridge wading blocked
        if (x > 46 && x < 63 && z > -115 && z < 75 && y <= -0.22) return true;
        // Eastern Harbor Sea east of the 2x Dawnport waterfront (x > 160.5)
        if (x > 160.5 && z >= -64 && z <= 76 && y <= -0.13) return true;
        // Courtyard SW mill pond water plane sits at y = 0.02
        const pd = Math.hypot((x - POND_CENTER_X) / 4.2, (z - POND_CENTER_Z) / 3.0);
        if (pd < 1.18 && y <= 0.01) return true;
        return false;
      }
    });

    this.particleTexture = createSoftParticleTexture();
    this.contactShadows = new ContactShadowManager();
    this.hitsplatMgr = new HitsplatManager(this.scene);
    this.initOverheadTagSprite();

    this.buildSkyDome();
    this.buildWorldEdgeMountains();
    this.buildVolumetricSunbeams();
    this.buildWorld();
    this.initCameraOcclusion();

    this.buildInstancedGrass();
    this.buildBotanicalClusters();
    this.buildPhase4GroundStorytelling();

    // Check WebGL availability
    this.hasWebGL = canCreateWebGLContext();
    if (this.hasWebGL) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
        this.renderer.setPixelRatio(getRecommendedPixelRatio());
        this.renderer.setSize(width, height, false);
        try {
          this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
          this.renderer.toneMappingExposure = 0.95;
          this.renderer.shadowMap.enabled = true;
          const rev = Number.parseInt(THREE.REVISION, 10) || 174;
          this.renderer.shadowMap.type =
            rev >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
        } catch {
          // Safe fallback if mock renderer omits properties
        }
        this.initPostProcessing(width, height);
        this.onContextLost = (e: Event) => {
          try {
            e.preventDefault();
          } catch {
            /* noop */
          }
          this.contextLost = true;
          this.webglContextLost = true;
          console.warn('[SceneShell] WebGL context lost:', e.type);
          this.disposeComposer();
        };
        this.onContextRestored = () => {
          this.contextLost = false;
          this.webglContextLost = false;
          console.info('[SceneShell] WebGL context restored; re-initializing renderer state.');
          if (!this.renderer) return;
          const w = this.container.clientWidth || DEFAULT_STAGE_WIDTH;
          const h = this.container.clientHeight || DEFAULT_STAGE_HEIGHT;
          try {
            this.renderer.setPixelRatio(getRecommendedPixelRatio());
            this.renderer.setSize(w, h, false);
            this.renderer.shadowMap.needsUpdate = true;
          } catch {
            // Safe fallback if mock renderer omits properties
          }
          this.initPostProcessing(w, h);
        };
        this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
        this.renderer.domElement.addEventListener(
          'webglcontextrestored',
          this.onContextRestored,
          false
        );
        this.renderer.domElement.className = 'scene-canvas';
        this.renderer.domElement.style.cursor = 'grab';
        this.renderer.domElement.style.position = 'absolute';
        this.renderer.domElement.style.inset = '0';
        this.renderer.domElement.style.zIndex = '0';
        this.container.appendChild(this.renderer.domElement);
        this.bindPointerEvents(this.renderer.domElement);
      } catch {
        this.disposeComposer();
        this.renderer = null;
        this.mountFallback();
      }
    } else {
      this.mountFallback();
    }

    if (!this.renderer) {
      this.bindPointerEvents(this.fallbackEl ?? this.container);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }

    // Window resize / orientationchange also drive the canvas + camera aspect so
    // the 3D canvas stays edge-to-edge on Chrome, Firefox, Safari and mobile
    // tablets/desktops when the view or device orientation changes.
    if (typeof window !== 'undefined') {
      this.windowResizeHandler = () => this.resize();
      window.addEventListener('resize', this.windowResizeHandler);
      window.addEventListener('orientationchange', this.windowResizeHandler);

      // Resume rendering when returning to the tab/app. Browsers may pause
      // requestAnimationFrame and drop the WebGL context while backgrounded.
      const resume = () => {
        try {
          this.resize();
        } catch {
          /* noop */
        }
        const tryRecover = () => {
          let lost = this.webglContextLost;
          try {
            const ctx = this.renderer?.getContext?.();
            if (ctx && typeof ctx.isContextLost === 'function' && ctx.isContextLost()) lost = true;
          } catch {
            /* noop */
          }
          if (lost) {
            try {
              this.recreateRenderer();
            } catch (err) {
              console.error('[SceneShell] renderer recreate failed:', err);
            }
          }
          try {
            if (this.tagTexture) this.tagTexture.needsUpdate = true;
            if (this.particleTexture) this.particleTexture.needsUpdate = true;
          } catch {
            /* noop */
          }
          try {
            this.resize();
          } catch {
            /* noop */
          }
          try {
            if (this.composer) {
              this.composer.render();
            } else if (this.renderer) {
              this.renderer.render(this.scene, this.camera);
            }
          } catch (err) {
            console.error('[SceneShell] resume render failed:', err);
          }
        };
        tryRecover();
        setTimeout(tryRecover, 150);
        setTimeout(tryRecover, 500);
      };
      this.visibilityHandler = () => {
        if (document.visibilityState === 'visible') resume();
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
      this.pageshowHandler = () => resume();
      window.addEventListener('pageshow', this.pageshowHandler);
      this.focusHandler = () => resume();
      window.addEventListener('focus', this.focusHandler);
    }

    this.initContextMenu();
  }

  public getDomElement(): HTMLElement {
    return this.renderer ? this.renderer.domElement : (this.fallbackEl ?? this.container);
  }

  private getBloomResolution(width: number, height: number): THREE.Vector2 {
    return new THREE.Vector2(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5))
    );
  }

  private disposeComposer(): void {
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // Older composer version may lack dispose
      }
      this.composer = null;
    }
    this.bloomPass = null;
  }

  private initPostProcessing(_width: number, _height: number): void {
    if (!this.renderer) return;
    this.disposeComposer();
    // Disabled: post-processing/bloom removed to avoid NaN blackout.
    this.composer = null;
    this.bloomPass = null;
    return;
  }
  private initOverheadTagSprite(): void {
    if (!canUse2DCanvas()) return;
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.tagCanvas = canvas;
    this.tagCtx = ctx;
    this.tagTexture = new THREE.CanvasTexture(canvas);
    this.tagTexture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: this.tagTexture,
      transparent: true,
      depthTest: false
    });
    this.tagSprite = new THREE.Sprite(mat);
    this.tagSprite.scale.set(2.9, 0.52, 1);
    this.tagSprite.visible = false;
    this.tagSprite.renderOrder = 980;
    this.scene.add(this.tagSprite);
  }

  private updateOverheadMonsterTag(): void {
    if (!this.tagSprite || !this.tagCtx || !this.tagCanvas || !this.tagTexture) return;
    const activeId = this.hoveredSpawnId ?? this.targetedSpawnId;
    if (!activeId) {
      this.tagSprite.visible = false;
      return;
    }
    const inst = this.monsterMap.get(activeId);
    if (!inst || !inst.rig.root.visible) {
      this.tagSprite.visible = false;
      return;
    }

    const pos = inst.rig.root.position;
    this.tagSprite.position.set(pos.x, pos.y + inst.rig.tagOffsetY, pos.z);
    this.tagSprite.visible = true;

    const key = `${inst.spawnId}:${this.playerCombatLevel}:${this.targetedSpawnId === inst.spawnId ? 'T' : 'H'}`;
    if (key === this.lastTagKey) return;
    this.lastTagKey = key;

    const ctx = this.tagCtx;
    const w = this.tagCanvas.width;
    const h = this.tagCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark translucent pill badge
    ctx.fillStyle = this.targetedSpawnId === inst.spawnId ? 'rgba(42, 14, 16, 0.86)' : 'rgba(18, 14, 22, 0.84)';
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(w - 22, 10);
    ctx.quadraticCurveTo(w - 8, 10, w - 8, 32);
    ctx.quadraticCurveTo(w - 8, h - 10, w - 22, h - 10);
    ctx.lineTo(22, h - 10);
    ctx.quadraticCurveTo(8, h - 10, 8, 32);
    ctx.quadraticCurveTo(8, 10, 22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.targetedSpawnId === inst.spawnId ? '#ef4444' : 'rgba(224, 185, 110, 0.65)';
    ctx.stroke();

    const lvlColor = getOsrsLevelColor(inst.combatLevel, this.playerCombatLevel);
    const namePart = `${inst.name} `;
    const lvlPart = `(Lv-${inst.combatLevel})`;

    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    const nameW = ctx.measureText(namePart).width;
    const lvlW = ctx.measureText(lvlPart).width;
    const startX = (w - (nameW + lvlW)) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
    ctx.fillText(namePart, startX + 1.5, h / 2 + 1.5);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(namePart, startX, h / 2);

    ctx.fillStyle = '#000000';
    ctx.fillText(lvlPart, startX + nameW + 1.5, h / 2 + 1.5);
    ctx.fillStyle = lvlColor;
    ctx.fillText(lvlPart, startX + nameW, h / 2);

    this.tagTexture.needsUpdate = true;
  }

  private createSculptedRockGeo(radius: number, detail = 2, seed = 1): THREE.BufferGeometry {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n =
        0.84 +
        0.16 * Math.sin(x * 3.1 + seed * 1.7) * Math.cos(z * 2.9 - seed * 0.8) +
        0.1 * Math.cos(y * 3.8 + x * 1.9 + seed);
      pos.setXYZ(i, x * n, y * n, z * n);
    }
    geo.computeVertexNormals();
    return geo;
  }

  private createConcaveGableRoofGeo(spanW: number, ridgeH: number, lengthZ: number): THREE.ExtrudeGeometry {
    const hw = spanW * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw - 0.35, -0.14);
    shape.quadraticCurveTo(-hw * 0.52, ridgeH * 0.24, 0, ridgeH);
    shape.quadraticCurveTo(hw * 0.52, ridgeH * 0.24, hw + 0.35, -0.14);
    shape.lineTo(hw + 0.16, -0.26);
    shape.quadraticCurveTo(hw * 0.48, ridgeH * 0.08, 0, ridgeH - 0.22);
    shape.quadraticCurveTo(-hw * 0.48, ridgeH * 0.08, -hw - 0.16, -0.26);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: lengthZ,
      bevelEnabled: true,
      bevelSegments: 2,
      curveSegments: 14,
      bevelSize: 0.04,
      bevelThickness: 0.04
    });
    geo.translate(0, 0, -lengthZ / 2);
    geo.computeVertexNormals();
    return geo;
  }

  private createFlaredSpireGeo(baseRadius: number, height: number, radialSegs = 20): THREE.LatheGeometry {
    const pts = [
      new THREE.Vector2(baseRadius * 1.18, 0.0),
      new THREE.Vector2(baseRadius * 0.9, height * 0.14),
      new THREE.Vector2(baseRadius * 0.62, height * 0.36),
      new THREE.Vector2(baseRadius * 0.36, height * 0.64),
      new THREE.Vector2(baseRadius * 0.15, height * 0.86),
      new THREE.Vector2(0.0, height)
    ];
    const geo = new THREE.LatheGeometry(pts, radialSegs);
    geo.computeVertexNormals();
    return geo;
  }

  private addGlowHalo(pos: THREE.Vector3, colorHex: string, baseScale = 1.5, phase = 0): void {
    if (!this.particleTexture) return;
    const mat = new THREE.SpriteMaterial({
      map: this.particleTexture,
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(baseScale * 0.85, baseScale * 0.85, 1);
    this.scene.add(sprite);
    this.glowHalos.push({ sprite, baseScale: baseScale * 0.85, phase });
  }

  private createLayeredFlame(scale = 1.0): THREE.Group {
    const flameGroup = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16 * scale, 0),
      new THREE.MeshBasicMaterial({ color: '#ea580c', transparent: true, opacity: 0.86 })
    );
    outer.scale.set(0.85, 1.85, 0.85);
    outer.position.y = 0.14 * scale;

    const mid = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.115 * scale, 0),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.92 })
    );
    mid.scale.set(0.8, 1.6, 0.8);
    mid.position.set(0.02 * scale, 0.12 * scale, 0.01 * scale);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075 * scale, 0),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    core.scale.set(0.75, 1.35, 0.75);
    core.position.y = 0.09 * scale;

    flameGroup.add(outer, mid, core);
    return flameGroup;
  }

  private addLanternPost(x: number, z: number, woodMat: THREE.Material, ironMat: THREE.Material, glowMat: THREE.Material, lightColor = '#ff9b3d'): void {
    const y = getTerrainHeight(x, z);
    const { group, lanternOffset } = createMedievalStreetlamp({
      ironMat,
      woodMat,
      glowMat,
      lightColor,
      height: 2.08,
      armReach: 0.4
    });
    group.position.set(x, y, z);
    this.scene.add(group);
    this.addContactShadow(() => x, () => z, 0.25);
    this.lanternGroups.push(group);
    const glowPos = new THREE.Vector3(x + lanternOffset.x, y + lanternOffset.y, z + lanternOffset.z);
    this.lanternPositions.push(glowPos);
    this.addGlowHalo(glowPos, lightColor, 1.6, x * 0.7 + z * 0.5);
  }

  private addStoneBrazier(x: number, z: number, stoneMat: THREE.Material, ironMat: THREE.Material, _flameMat: THREE.Material): void {
    const y = getTerrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);

    // Turned stone pedestal urn
    const urnPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.44, 0.12),
      new THREE.Vector2(0.28, 0.24),
      new THREE.Vector2(0.22, 0.5),
      new THREE.Vector2(0.34, 0.66),
      new THREE.Vector2(0.38, 0.74),
      new THREE.Vector2(0.0, 0.74)
    ];
    const ped = new THREE.Mesh(new THREE.LatheGeometry(urnPts, 18), stoneMat);
    ped.castShadow = true;
    ped.receiveShadow = true;

    const bowlPts = [
      new THREE.Vector2(0.0, 0.72),
      new THREE.Vector2(0.24, 0.74),
      new THREE.Vector2(0.42, 0.88),
      new THREE.Vector2(0.46, 0.96),
      new THREE.Vector2(0.38, 0.96),
      new THREE.Vector2(0.22, 0.8)
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 18), ironMat);
    bowl.castShadow = true;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34),
        new THREE.Vector3(Math.cos(a) * 0.48, 0.82, Math.sin(a) * 0.48),
        new THREE.Vector3(Math.cos(a) * 0.45, 0.96, Math.sin(a) * 0.45)
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(legCurve, 10, 0.022, 8, false), ironMat));
    }
    const flm = this.createLayeredFlame(1.25);
    flm.position.y = 0.94;
    this.torchFlames.push(flm);
    group.add(ped, bowl, flm);
    this.scene.add(group);

    this.addGlowHalo(new THREE.Vector3(x, y + 1.18, z), '#ff9b3d', 1.85, x + z);
  }

  public getTerrainHeight(x: number, z: number): number {
    return getTerrainHeight(x, z);
  }

  private getZoomInFactor(distance: number): number {
    return THREE.MathUtils.clamp(
      1 - (distance - MIN_CAMERA_DISTANCE) / (MAX_CAMERA_DISTANCE - MIN_CAMERA_DISTANCE),
      0,
      1
    );
  }

  private getPitchBounds(distance: number): { minPitch: number; maxPitch: number } {
    if (this.isPlayerInCellar()) {
      return {
        minPitch: CELLAR_MIN_CAMERA_PITCH,
        maxPitch: CELLAR_MAX_CAMERA_PITCH
      };
    }
    const zf = this.getZoomInFactor(distance);
    return {
      minPitch: THREE.MathUtils.lerp(0.16, 0.05, zf),
      maxPitch: THREE.MathUtils.lerp(THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(24), zf)
    };
  }

  private setTargetZoomDistance(newDist: number, autoAdjustPitch = true): void {
    if (this.isPlayerInCellar()) {
      const clamped = THREE.MathUtils.clamp(
        newDist,
        CELLAR_MIN_CAMERA_DISTANCE,
        CELLAR_MAX_CAMERA_DISTANCE
      );
      this.targetDistance = clamped;
      if (autoAdjustPitch) {
        const wideT = THREE.MathUtils.clamp(
          (clamped - CELLAR_MIN_CAMERA_DISTANCE) /
            (CELLAR_MAX_CAMERA_DISTANCE - CELLAR_MIN_CAMERA_DISTANCE),
          0,
          1
        );
        const autoPitch = THREE.MathUtils.lerp(
          CELLAR_MIN_CAMERA_PITCH,
          CELLAR_DEFAULT_CAMERA_PITCH,
          wideT
        );
        this.targetPitch = THREE.MathUtils.clamp(
          autoPitch,
          CELLAR_MIN_CAMERA_PITCH,
          CELLAR_MAX_CAMERA_PITCH
        );
      } else {
        this.targetPitch = THREE.MathUtils.clamp(
          this.targetPitch,
          CELLAR_MIN_CAMERA_PITCH,
          CELLAR_MAX_CAMERA_PITCH
        );
      }
      this.onZoomChange?.(clamped);
      return;
    }
    const clamped = Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, newDist));
    this.targetDistance = clamped;
    const bounds = this.getPitchBounds(clamped);
    if (autoAdjustPitch) {
      const wideT = THREE.MathUtils.clamp(
        (clamped - MIN_CAMERA_DISTANCE) / (DEFAULT_CAMERA_DISTANCE - MIN_CAMERA_DISTANCE),
        0,
        1
      );
      const autoPitch = THREE.MathUtils.lerp(THREE.MathUtils.degToRad(9), DEFAULT_CAMERA_PITCH, wideT);
      this.targetPitch = Math.max(bounds.minPitch, Math.min(bounds.maxPitch, autoPitch));
    } else {
      this.targetPitch = Math.max(bounds.minPitch, Math.min(bounds.maxPitch, this.targetPitch));
    }
    this.onZoomChange?.(clamped);
  }

  private computeOrbitCameraPos(
    lookAt: THREE.Vector3,
    yaw: number,
    pitch: number,
    distance: number
  ): THREE.Vector3 {
    return new THREE.Vector3(
      lookAt.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      lookAt.y + Math.sin(pitch) * distance,
      lookAt.z + Math.cos(yaw) * Math.cos(pitch) * distance
    );
  }

  private computeSafeCameraPos(
    lookAt: THREE.Vector3,
    yaw: number,
    pitch: number,
    distance: number
  ): THREE.Vector3 {
    if (this.isPlayerInCellar()) {
      const d = THREE.MathUtils.clamp(
        distance,
        CELLAR_MIN_CAMERA_DISTANCE,
        CELLAR_MAX_CAMERA_DISTANCE
      );
      const p = THREE.MathUtils.clamp(pitch, CELLAR_MIN_CAMERA_PITCH, CELLAR_MAX_CAMERA_PITCH);
      const px = this.playerGroup ? this.playerGroup.position.x : CELLAR_SPAWN_POS.x;
      const pz = this.playerGroup ? this.playerGroup.position.z : CELLAR_SPAWN_POS.z;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const pivot =
        this.focusMode === 'gameplay'
          ? new THREE.Vector3(px - rightX * 0.16, CELLAR_OFFSET_Y + 1.38, pz - rightZ * 0.16)
          : lookAt;
      const pos = this.computeOrbitCameraPos(pivot, yaw, p, d);
      pos.x = THREE.MathUtils.clamp(pos.x, CELLAR_CAMERA_BOUNDS.minX, CELLAR_CAMERA_BOUNDS.maxX);
      pos.z = THREE.MathUtils.clamp(pos.z, CELLAR_CAMERA_BOUNDS.minZ, CELLAR_CAMERA_BOUNDS.maxZ);
      pos.y = THREE.MathUtils.clamp(pos.y, CELLAR_CAMERA_BOUNDS.minY, CELLAR_CAMERA_BOUNDS.maxY);
      return pos;
    }

    // Anchor camera orbit sphere on the hero pivot so wide 28° views reveal horizon & sky
    const zf = this.getZoomInFactor(distance);
    const px = this.playerGroup ? this.playerGroup.position.x : DEFAULT_IDLE_PLAYER_POS.x;
    const pz = this.playerGroup ? this.playerGroup.position.z : DEFAULT_IDLE_PLAYER_POS.z;
    const py = getTerrainHeight(px, pz);
    const pivot =
      this.focusMode === 'gameplay'
        ? new THREE.Vector3(px, py + THREE.MathUtils.lerp(0.62, 1.24, zf), pz)
        : lookAt;
    const pos = this.computeOrbitCameraPos(pivot, yaw, pitch, distance);
    const minCamClear = THREE.MathUtils.lerp(1.6, 0.65, zf);
    const rayClear = THREE.MathUtils.lerp(1.15, 0.45, zf);
    pos.y = Math.max(pos.y, getTerrainHeight(pos.x, pos.z) + minCamClear);
    for (const frac of [0.25, 0.5, 0.75]) {
      const sx = lookAt.x + (pos.x - lookAt.x) * frac;
      const sz = lookAt.z + (pos.z - lookAt.z) * frac;
      const sy = lookAt.y + (pos.y - lookAt.y) * frac;
      const minClear = getTerrainHeight(sx, sz) + rayClear;
      if (sy < minClear) {
        pos.y += (minClear - sy) / frac;
      }
    }
    return pos;
  }

  private computeDesiredLookAt(distForBlend = this.orbitDistance): THREE.Vector3 {
    const px = this.playerGroup ? this.playerGroup.position.x : DEFAULT_IDLE_PLAYER_POS.x;
    const pz = this.playerGroup ? this.playerGroup.position.z : DEFAULT_IDLE_PLAYER_POS.z;
    const inCellar = this.isPlayerInCellar();
    const py = inCellar ? CELLAR_OFFSET_Y : getTerrainHeight(px, pz);

    if (this.focusMode === 'character_creation') {
      // Shift lookAt right along camera-right so Hero sits clearly left-center beside Character Creation panel
      const rightX = Math.cos(this.orbitYaw);
      const rightZ = -Math.sin(this.orbitYaw);
      return new THREE.Vector3(px + rightX * 0.34, py + 1.28, pz + rightZ * 0.34);
    }

    if (this.focusMode === 'npc_dialogue' && this.focusNpcId) {
      const npc = this.npcRigs.find((r) => r.id === this.focusNpcId);
      if (npc) {
        const nx = npc.root.position.x;
        const nz = npc.root.position.z;
        const ny =
          this.oakhavenCellar && isPointInCellar(nx, nz)
            ? CELLAR_OFFSET_Y
            : getTerrainHeight(nx, nz);
        return new THREE.Vector3(
          THREE.MathUtils.lerp(px, nx, 0.5),
          THREE.MathUtils.lerp(py, ny, 0.5) + 1.38,
          THREE.MathUtils.lerp(pz, nz, 0.5)
        );
      }
    }

    if (inCellar && this.focusMode === 'gameplay') {
      const forwardX = -Math.sin(this.orbitYaw);
      const forwardZ = -Math.cos(this.orbitYaw);
      const rightX = Math.cos(this.orbitYaw);
      const rightZ = -Math.sin(this.orbitYaw);
      const lookX = THREE.MathUtils.clamp(px + forwardX * 1.45 - rightX * 0.16, 491.6, 508.4);
      const lookZ = THREE.MathUtils.clamp(pz + forwardZ * 1.45 - rightZ * 0.16, 492.6, 507.4);
      const lookY = py + 1.45;
      return new THREE.Vector3(lookX, lookY, lookZ);
    }

    // Horizon-revealing look target across hero toward Keep, mountains & twilight sky
    const zf = this.getZoomInFactor(distForBlend);
    const lookY = py + THREE.MathUtils.lerp(3.15, 1.42, zf);
    const lateral = this.focusMode === 'gameplay' ? 0.12 * zf : 0;
    const rightX = Math.cos(this.orbitYaw);
    const rightZ = -Math.sin(this.orbitYaw);
    return new THREE.Vector3(px + rightX * lateral, lookY, pz + rightZ * lateral);
  }

  private syncCellarCeilingCulling(): void {
    const rafters = this.oakhavenCellar?.group.getObjectByName('cellar_ceiling_rafters');
    if (rafters) {
      rafters.visible = this.camera.position.y < CELLAR_OFFSET_Y + 4.15;
    }
  }

  private snapCameraImmediate(): void {
    this.orbitDistance = this.targetDistance;
    this.orbitPitch = this.targetPitch;
    this.orbitYaw = this.targetYaw;
    const center = this.computeDesiredLookAt(this.orbitDistance);
    this.targetLookAt.copy(center);
    this.currentLookAt.copy(center);
    const camPos = this.computeSafeCameraPos(
      center,
      this.orbitYaw,
      this.orbitPitch,
      this.orbitDistance
    );
    this.camera.position.copy(camPos);
    this.camera.lookAt(center);
    this.syncCellarCeilingCulling();
  }

  /**
   * Returns false when the camera position or look-at target contains NaN or
   * Infinity, which would cause Three.js to produce blank frames. Used as a
   * defensive render-loop guard so a single bad frame cannot darken the scene.
   */
  private isCameraFinite(): boolean {
    const p = this.camera.position;
    const l = this.currentLookAt;
    return (
      p !== null &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      Number.isFinite(p.z) &&
      Number.isFinite(l.x) &&
      Number.isFinite(l.y) &&
      Number.isFinite(l.z)
    );
  }

  /**
   * Collects every mesh tagged `userData.occludable === true` (individual
   * prop/canopy sub-meshes only — never shared parent groups) so camera
   * occlusion can hide/restore them per-frame without touching world rendering.
   */
  private initCameraOcclusion(): void {
    this.occludableMeshes = [];
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.occludable === true) {
        this.occludableMeshes.push(obj);
      }
    });
  }

  /**
   * Camera occlusion: raycasts from the camera toward the player and hides ONLY
   * the closest individual occludable sub-mesh that blocks the sightline.
   *
   * Every frame every occludable sub-mesh is restored to visible first, so
   * nothing stays hidden once the sightline is clear. We never hide a shared
   * parent scene/world group and never turn off the renderer/composer.
   */
  private updateCameraOcclusion(): void {
    // Disabled: camera occlusion must never hide meshes/parent groups.
    for (const mesh of this.occludableMeshes) {
      mesh.visible = true;
    }
  }

  /**
   * Sanitizes the camera near/far planes and the sun shadow frustum so they are
   * always finite and ordered (near < far). Prevents geometry approaching the
   * camera from clipping into an invalid plane and blacking out the frame.
   */
  private sanitizeCameraPlanes(): void {
    const cam = this.camera;
    let near = cam.near;
    let far = cam.far;
    if (!Number.isFinite(near) || near <= 0) near = 0.05;
    if (!Number.isFinite(far) || far <= near) far = near + 1.0;
    if (near !== cam.near || far !== cam.far) {
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
    }

    const sun = this.sunLight;
    if (sun && sun.shadow && sun.shadow.camera) {
      const sc = sun.shadow.camera;
      let sni = sc.near;
      let sfar = sc.far;
      if (!Number.isFinite(sni) || sni <= 0) sni = 0.5;
      if (!Number.isFinite(sfar) || sfar <= sni) sfar = sni + 1.0;
      let shadowChanged = false;
      if (!Number.isFinite(sc.left) || !Number.isFinite(sc.right) || sc.left >= sc.right) {
        sc.left = -26;
        sc.right = 26;
        shadowChanged = true;
      }
      if (!Number.isFinite(sc.top) || !Number.isFinite(sc.bottom) || sc.top <= sc.bottom) {
        sc.top = 26;
        sc.bottom = -26;
        shadowChanged = true;
      }
      if (sni !== sc.near) {
        sc.near = sni;
        shadowChanged = true;
      }
      if (sfar !== sc.far) {
        sc.far = sfar;
        shadowChanged = true;
      }
      if (shadowChanged && this.renderer) {
        try {
          this.renderer.shadowMap.needsUpdate = true;
        } catch {
          /* noop */
        }
      }
    }
  }

  /** Temporary debug toggle: bypass EffectComposer and render straight to renderer. */
  public setForceDirectRenderer(enabled: boolean): void {
    this.forceDirectRenderer = enabled;
    console.info(`[SceneShell] forceDirectRenderer = ${enabled}`);
  }

  /** Returns whether the WebGL context is currently lost. */
  public isWebGLContextLost(): boolean {
    return this.webglContextLost;
  }

  public setZoomDistance(dist: number, immediate = false): void {
    this.setTargetZoomDistance(dist, true);
    if (immediate) {
      this.snapCameraImmediate();
    }
  }

  public applyPinchScale(scale: number): void {
    const safeScale = Math.max(0.25, Math.min(4, scale));
    this.setTargetZoomDistance(this.targetDistance / safeScale, true);
  }

  public setCameraFocusMode(mode: CameraFocusMode, npcId?: string, immediate = false): void {
    if (mode !== 'npc_dialogue') this.dialogueNpcTurn = null;
    // Track pause-while-talking state on ambient NPCs so the wander loop skips
    // them while a conversation is open and resumes when it closes.
    const wasDialogue = this.focusMode === 'npc_dialogue';
    if (mode === 'npc_dialogue' && npcId) {
      const inst = this.ambientNpcs.find((n) => n.id === npcId);
      if (inst) inst.talking = true;
    } else if (wasDialogue) {
      for (const n of this.ambientNpcs) n.talking = false;
    }
    if (mode === 'character_creation') {
      if (this.focusMode === 'gameplay') {
        this.savedGameplayCamera = {
          yaw: this.targetYaw,
          pitch: this.targetPitch,
          distance: this.targetDistance
        };
      }
      this.focusMode = 'character_creation';
      this.focusNpcId = null;
      this.targetDistance = HERO_CLOSEUP_DISTANCE;
      this.targetPitch = 0.2;
      this.targetYaw = (this.playerGroup?.rotation.y ?? Math.PI) - 0.6;
      this.onZoomChange?.(this.targetDistance);
      if (immediate || this.animTime < 0.05) {
        this.snapCameraImmediate();
      }
      return;
    }

    if (mode === 'npc_dialogue') {
      if (this.focusMode === 'gameplay') {
        this.savedGameplayCamera = {
          yaw: this.targetYaw,
          pitch: this.targetPitch,
          distance: this.targetDistance
        };
      }
      this.focusMode = 'npc_dialogue';
      this.focusNpcId = npcId ?? null;
      const npc = npcId ? this.npcRigs.find((r) => r.id === npcId) : undefined;
      if (npc && this.playerGroup) {
        const nx = npc.root.position.x;
        const nz = npc.root.position.z;
        let px = this.playerGroup.position.x;
        let pz = this.playerGroup.position.z;
        const pairDist = Math.hypot(px - nx, pz - nz);
        const hearthClear = Math.hypot(px, pz);

        // Step hero close (~1.25m) on open side away from Hearth (0, 0) if too far or blocked
        if (pairDist > 1.45 || pairDist < 0.75 || hearthClear < 1.6) {
          let dirX = pairDist > 0.01 ? (px - nx) / pairDist : 0.7;
          let dirZ = pairDist > 0.01 ? (pz - nz) / pairDist : 0.7;
          let tx = nx + dirX * 1.25;
          let tz = nz + dirZ * 1.25;
          if (Math.hypot(tx, tz) < 1.9) {
            // Bias direction away from Hearth (0, 0)
            const awayLen = Math.hypot(nx, nz) || 1;
            dirX = nx / awayLen;
            dirZ = nz / awayLen;
            tx = nx + dirX * 1.25;
            tz = nz + dirZ * 1.25;
          }
          px = tx;
          pz = tz;
          this.playerGroup.position.set(px, getTerrainHeight(px, pz), pz);
        }

        const dx = nx - px;
        const dz = nz - pz;
        const faceAngle = Math.atan2(dx, dz);
        this.playerGroup.rotation.y = faceAngle;
        // Smoothly turn the NPC to face the player instead of snapping 180°.
        this.dialogueNpcTurn = { id: npc.id, targetYaw: faceAngle + Math.PI };

        // Score perpendicular 3/4 azimuths around the pair midpoint clear of Hearth & lanterns
        const lookX = THREE.MathUtils.lerp(px, nx, 0.5);
        const lookZ = THREE.MathUtils.lerp(pz, nz, 0.5);
        const candidates = [
          faceAngle + Math.PI * 0.42,
          faceAngle - Math.PI * 0.42,
          faceAngle + Math.PI * 0.58,
          faceAngle - Math.PI * 0.58
        ];
        const pointToSegDist = (
          qx: number,
          qz: number,
          ax: number,
          az: number,
          bx: number,
          bz: number
        ): number => {
          const abx = bx - ax;
          const abz = bz - az;
          const lenSq = abx * abx + abz * abz;
          if (lenSq < 0.0001) return Math.hypot(qx - ax, qz - az);
          const t = Math.max(0, Math.min(1, ((qx - ax) * abx + (qz - az) * abz) / lenSq));
          return Math.hypot(qx - (ax + abx * t), qz - (az + abz * t));
        };

        let bestYaw = candidates[0];
        let bestScore = -Infinity;
        for (const yaw of candidates) {
          const cx = lookX + Math.sin(yaw) * NPC_DIALOGUE_DISTANCE;
          const cz = lookZ + Math.cos(yaw) * NPC_DIALOGUE_DISTANCE;
          const bgX = lookX - Math.sin(yaw) * 2.2;
          const bgZ = lookZ - Math.cos(yaw) * 2.2;
          let minLanternDist = 12;
          for (const lp of this.lanternPositions) {
            const dCam = Math.hypot(cx - lp.x, cz - lp.z);
            const dSeg = pointToSegDist(lp.x, lp.z, cx, cz, lookX, lookZ);
            minLanternDist = Math.min(minLanternDist, dCam, dSeg * 1.4);
          }
          // Keep Hearth (0, 0) away from both the camera lens and the backdrop directly behind midpoint
          const hearthCamDist = Math.hypot(cx, cz);
          const hearthRayDist = pointToSegDist(0, 0, cx, cz, bgX, bgZ);
          const score =
            Math.min(minLanternDist, 4.0) * 2.2 +
            Math.min(hearthCamDist, 4.5) * 1.3 +
            Math.min(hearthRayDist, 3.5) * 1.5;
          if (score > bestScore) {
            bestScore = score;
            bestYaw = yaw;
          }
        }
        this.targetYaw = bestYaw;
      }
      this.targetDistance = NPC_DIALOGUE_DISTANCE;
      this.targetPitch = 0.13;
      this.onZoomChange?.(this.targetDistance);
      if (immediate) this.snapCameraImmediate();
      return;
    }

    this.focusMode = 'gameplay';
    this.focusNpcId = null;
    if (this.savedGameplayCamera) {
      this.targetYaw = this.savedGameplayCamera.yaw;
      this.targetPitch = this.savedGameplayCamera.pitch;
      this.targetDistance = Math.max(
        MIN_CAMERA_DISTANCE,
        Math.min(MAX_CAMERA_DISTANCE, this.savedGameplayCamera.distance)
      );
      this.savedGameplayCamera = null;
    }
    this.onZoomChange?.(this.targetDistance);
    if (immediate) this.snapCameraImmediate();
  }

  private mountFallback(): void {
    const fallback = document.createElement('div');
    fallback.className = 'scene-fallback';
    fallback.innerHTML =
      '<div class="scene-fallback-title">Keep of Oakhaven</div>' +
      '<div class="scene-fallback-sub" data-role="fallback-activity">Courtyard Watch</div>';
    this.container.appendChild(fallback);
    this.fallbackEl = fallback;
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(820, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#11132e') },
        uMidColor: { value: new THREE.Color('#33234a') },
        uHorizonColor: { value: new THREE.Color('#bf6840') },
        uHorizonGoldColor: { value: new THREE.Color('#ffbe6b') },
        uFogColor: { value: new THREE.Color(FOG_COLOR_HEX) },
        uSunDir: { value: SUN_DIR.clone() },
        uMoonDir: { value: MOON_DIR.clone() },
        uTime: { value: 0 }
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);
  }

  private buildWorldEdgeMountains(): void {
    this.worldEdgeMountains = createWorldEdgeMountainRange({ textures: this.textures });
    this.scene.add(this.worldEdgeMountains);
  }

  private buildVolumetricSunbeams(): void {
    const beamSpecs: Array<[number, number, number, number, number]> = [
      [-6.5, 6.4, -7.8, 4.6, 15.0],
      [-1.2, 7.0, -9.2, 5.4, 16.5],
      [4.2, 6.8, -5.8, 4.2, 14.5],
      [-5.2, 5.8, 3.2, 4.0, 13.5],
      [7.8, 6.5, 1.6, 4.4, 15.0]
    ];
    for (let i = 0; i < beamSpecs.length; i++) {
      const [bx, by, bz, bw, bh] = beamSpecs[i];
      const mat = new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float edge = sin(vUv.x * 3.14159);
            edge = pow(max(0.0, edge), 2.1);
            float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float shimmer = 0.78 + 0.22 * sin(uTime * 0.65 + uPhase + vUv.x * 4.2);
            float alpha = edge * vert * shimmer * 0.13;
            vec3 col = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.9, 0.64), vUv.y);
            // Clamp so no NaN/Inf reaches the bloom/tone-mapping passes.
            gl_FragColor = vec4(clamp(col, 0.0, 2.0), clamp(alpha, 0.0, 1.0));
          }
        `,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: i * 1.37 }
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.set(0.18, 0.42, 0.62);
      mesh.renderOrder = 3;
      this.sunbeamMeshes.push(mesh);
      this.sunbeamMats.push(mat);
      this.scene.add(mesh);
    }
  }

  /**
   * Bilinear sample of the sculpted terrain vertex colors. The ground is a
   * 320x320 PlaneGeometry with 180x180 segments rotated to XZ, so the grid is
   * regular and cheap to index. Used by TerrainEdgeBlender to feather overlay
   * edges toward the actual underlying terrain color (grass, sand, water bed,
   * already-paved plaza, etc.).
   */
  private sampleGroundColor(x: number, z: number, out = new THREE.Color()): THREE.Color {
    // The Dawnport harbor sea begins beyond the 320-unit terrain plane; use the
    // water shader's deep/shallow tones so pier feather bands blend into water.
    if (x > 160.5 && z >= -64 && z <= 76) {
      const t = Math.min(1, Math.max(0, (x - 160.5) / 8));
      return out.copy(HARBOR_SHALLOW_COLOR).lerp(HARBOR_DEEP_COLOR, t);
    }

    const geometry = this.groundMesh?.geometry;
    const position = geometry?.attributes.position;
    const color = geometry?.attributes.color;
    if (
      !(position instanceof THREE.BufferAttribute) ||
      !(color instanceof THREE.BufferAttribute)
    ) {
      return out.setHex(0x648249);
    }
    if (!this.groundColorBox) {
      this.groundColorBox = new THREE.Box3().setFromBufferAttribute(position);
    }
    return sampleTerrainColorGrid(position, color, x, z, out, this.groundColorBox);
  }

  private buildSculptedTerrain(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(320, 320, 180, 180);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tmpColor = new THREE.Color();

    // Vertex colors store subtle regional macro-tint & elevation mood (multiplied smoothly with splat albedo)
    const cNeutral = new THREE.Color('#c8c4bc');
    const cOliveMeadow = new THREE.Color('#8e9c74');
    const cDeepMoss = new THREE.Color('#5a6d49');
    const cBeachTint = new THREE.Color('#c7b185');
    const cSeaBedTint = new THREE.Color('#275464');
    const cPondBedTint = new THREE.Color('#35484f');
    const cSlateTint = new THREE.Color('#6a667c');
    const cPeakTint = new THREE.Color('#86819b');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const pd = Math.hypot((x - POND_CENTER_X) / 4.0, (z - POND_CENTER_Z) / 2.9);
      const riverX = getSilverbrookRiverCenterX(z);
      const inRiver = x > 46 && x < 63 && z > -115 && z < 75 && Math.abs(x - riverX) < 4.4 && y < -0.14;
      const inEastSea = x > 160.5 && z >= -64 && z <= 76 && y < -0.1;
      const noise = (Math.sin(x * 0.9 + z * 0.7) + Math.cos(x * 0.45 - z * 1.1)) * 0.25 + 0.5;

      if (y > 1.35) {
        tmpColor.copy(cSlateTint).lerp(cPeakTint, smoothstep(1.35, 5.2, y) * 0.7 + noise * 0.3);
      } else if (inEastSea || (Math.abs(x) <= 68 && z > 32 && y < -0.1)) {
        tmpColor.copy(cSeaBedTint).lerp(cBeachTint, smoothstep(-0.85, -0.1, y));
      } else if (inRiver) {
        tmpColor.copy(cPondBedTint).lerp(cSeaBedTint, 0.45).lerp(cBeachTint, smoothstep(-0.75, -0.15, y) * 0.5);
      } else if (Math.abs(x) <= 68 && z > 16.5) {
        tmpColor.copy(cOliveMeadow).lerp(cBeachTint, smoothstep(16.5, 25.5, z));
      } else if (y < -0.12 || pd < 1.05) {
        tmpColor.copy(cPondBedTint).lerp(cBeachTint, smoothstep(-0.46, 0.0, y));
      } else if (z < -13 && x < 70) {
        tmpColor.copy(cDeepMoss).lerp(cSlateTint, smoothstep(-32, -52, z) * smoothstep(8, 22, Math.abs(x)) * 0.65);
      } else {
        tmpColor.copy(cOliveMeadow).lerp(cNeutral, 0.32 + noise * 0.22);
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Exactly 4 RGBA splat samplers (+1 shadow map = 5 texture units, far below WebGL's 16-unit limit)
    const getOrFallback = (name: 'cobble' | 'dirt' | 'mossy_stone' | 'grass', fallbackHex: string): THREE.Texture => {
      const set = this.textures.get(name);
      if (set.map) {
        set.map.wrapS = THREE.RepeatWrapping;
        set.map.wrapT = THREE.RepeatWrapping;
        return set.map;
      }
      const fb = createSplatFallbackTexture(fallbackHex);
      this.splatFallbackTextures.push(fb);
      return fb;
    };

    const splatCobble = getOrFallback('cobble', '#8c8070');
    const splatDirt = getOrFallback('dirt', '#5c4b3a');
    const splatMossStone = getOrFallback('mossy_stone', '#566146');
    const splatGrass = getOrFallback('grass', '#52663b');

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.03,
      flatShading: false
    });

    const splatUniforms = {
      uSplatCobble: { value: splatCobble },
      uSplatDirt: { value: splatDirt },
      uSplatMossStone: { value: splatMossStone },
      uSplatGrass: { value: splatGrass }
    };
    terrainMat.userData.splatUniforms = splatUniforms;

    terrainMat.onBeforeCompile = (shader) => {
      if (!shader || !shader.uniforms || !shader.vertexShader || !shader.fragmentShader) {
        return;
      }
      shader.uniforms.uSplatCobble = splatUniforms.uSplatCobble;
      shader.uniforms.uSplatDirt = splatUniforms.uSplatDirt;
      shader.uniforms.uSplatMossStone = splatUniforms.uSplatMossStone;
      shader.uniforms.uSplatGrass = splatUniforms.uSplatGrass;

      shader.vertexShader = `varying vec3 vSplatWorldPos;\nvarying vec2 vSplatUv;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vSplatWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vSplatUv = uv;`
      );

      const fsHeader = /* glsl */ `
        uniform sampler2D uSplatCobble;
        uniform sampler2D uSplatDirt;
        uniform sampler2D uSplatMossStone;
        uniform sampler2D uSplatGrass;
        varying vec3 vSplatWorldPos;
        varying vec2 vSplatUv;

        float tpHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }

        float tpNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tpHash(i), tpHash(i + vec2(1.0, 0.0)), u.x),
            mix(tpHash(i + vec2(0.0, 1.0)), tpHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float tpFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += tpNoise(p) * a;
            p = p * 2.03 + vec2(17.1, 31.7);
            a *= 0.5;
          }
          return v;
        }

        float tpSdBox(vec2 p, vec2 c, vec2 b) {
          vec2 d = abs(p - c) - b;
          return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        }

        float tpSdCircle(vec2 p, vec2 c, float r) {
          return length(p - c) - r;
        }
      `;

      let fs = `${fsHeader}\n${shader.fragmentShader}`;
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 sp = vSplatWorldPos.xz;
         float spy = vSplatWorldPos.y;
         float fbmMacro = tpFbm(sp * 0.09);
         float fbmMid = tpFbm(sp * 0.28 + vec2(4.2, -7.1));
         float fbmEdge = (tpFbm(sp * 0.52) - 0.5) * 1.65 + (fbmMid - 0.5) * 0.85;
         float unusedUvKeep = vSplatUv.x * 0.0;

         // Tileable world-space samples (multi-scale break-up eliminates obvious grid tiling)
         vec3 texCobble = texture2D(uSplatCobble, sp * 0.22).rgb;
         vec3 texDirt = mix(
           texture2D(uSplatDirt, sp * 0.16).rgb,
           texture2D(uSplatDirt, sp * 0.055 + vec2(0.37, 0.61)).rgb,
           0.34
         );
         vec3 texMoss = texture2D(uSplatMossStone, sp * 0.19).rgb;
         vec3 texGrass = mix(
           texture2D(uSplatGrass, sp * 0.21).rgb,
           texture2D(uSplatGrass, sp * 0.068 + vec2(0.51, 0.19)).rgb,
           0.42
         );
         // Gentle olive/sage macro variation on meadows
         texGrass *= mix(vec3(0.84, 0.88, 0.78), vec3(1.12, 1.08, 0.94), fbmMacro);

         // --- Cobblestone SDFs (Oakhaven Keep plaza, avenues, courtyards & Dawnport streets) ---
         float dCobble = tpSdCircle(sp, vec2(0.0, 0.0), 4.85);
         dCobble = min(dCobble, tpSdBox(sp, vec2(0.0, -0.5), vec2(2.25, 16.5)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(0.0, 0.0), vec2(21.6, 2.25)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(-13.5, -7.8), vec2(6.45, 5.7)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(13.6, -7.8), vec2(6.05, 5.7)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(11.2, 7.6), vec2(3.65, 5.25)));
         dCobble = min(dCobble, tpSdCircle(sp, vec2(102.0, 6.0), 11.2));
         dCobble = min(dCobble, tpSdBox(sp, vec2(102.0, 6.0), vec2(6.0, 72.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(112.0, 6.0), vec2(48.0, 6.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(112.0, -30.0), vec2(48.0, 5.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(112.0, 42.0), vec2(48.0, 5.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(70.0, 6.0), vec2(5.0, 72.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(140.0, 6.0), vec2(5.0, 72.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(102.0, 30.0), vec2(13.0, 10.0)));
         dCobble = min(dCobble, tpSdBox(sp, vec2(102.0, -12.0), vec2(36.0, 4.5)));
         float wCobble = 1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.cobbleFeather[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.cobbleFeather[1].toFixed(2)}, dCobble + fbmEdge * ${TERRAIN_SPLAT_BLEND_CONFIG.cobbleFbmWeight.toFixed(2)});

         // --- Packed Dirt SDFs (East Trade Road, South coastal road, Silverbrook footpaths, road shoulders & banks) ---
         float tradeZ = sp.x < 50.0 ? -4.0 * smoothstep(22.0, 46.0, sp.x) : -4.0 + 10.0 * smoothstep(58.0, 82.0, sp.x);
         float dTrade = max(abs(sp.y - tradeZ) - 2.35, max(20.5 - sp.x, sp.x - 84.5));
         float dSouth = max(abs(sp.x) - 2.25, max(14.5 - sp.y, sp.y - 31.8));
         float dFoot = max(abs(sp.y - 15.8) - 1.85, max(41.5 - sp.x, sp.x - 68.5));
         float dCobbleShoulder = abs(dCobble) - 1.55;
         float dDirt = min(min(dTrade, dSouth), min(dFoot, dCobbleShoulder));
         float wDirt = 1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.dirtFeather[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.dirtFeather[1].toFixed(2)}, dDirt + fbmEdge * ${TERRAIN_SPLAT_BLEND_CONFIG.dirtFbmWeight.toFixed(2)});
         // Pond & river bank earthy dirt ring (widened feathered FBM breakup eliminates sharp shoreline rings)
         float pd = length((sp - vec2(-13.2, 7.6)) / vec2(4.2, 3.0)) + (fbmMid - 0.5) * 0.14;
         float pondBank = smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.pondBankInner[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.pondBankInner[1].toFixed(2)}, pd) * (1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.pondBankOuter[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.pondBankOuter[1].toFixed(2)}, pd));
         float riverX = 54.0 + sin(sp.y * 0.055) * 2.4;
         float riverDist = abs(sp.x - riverX) + (fbmMid - 0.5) * 0.65;
         float riverBand = smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.riverBankInner[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.riverBankInner[1].toFixed(2)}, riverDist) * (1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.riverBankOuter[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.riverBankOuter[1].toFixed(2)}, riverDist));
         float riverMask = smoothstep(42.0, 46.5, sp.x) * (1.0 - smoothstep(62.5, 67.0, sp.x)) * smoothstep(-118.0, -112.0, sp.y) * (1.0 - smoothstep(72.0, 78.0, sp.y));
         wDirt = clamp(max(wDirt, max(pondBank * 0.88, riverBand * riverMask * 0.78)), 0.0, 1.0);

         // --- Mossy Stone SDFs (Whisperwood road & sanctuary ruins, Keep wall foundations, rocky outcrops) ---
         float northX = sin((sp.y + 16.0) * 0.09) * 3.0;
         float dNorthRoad = max(abs(sp.x - northX) - 1.95, max(-60.5 - sp.y, sp.y + 15.0));
         float dSanc = tpSdCircle(sp, vec2(-13.0, -35.0), 5.1);
         float dWallN = max(abs(sp.y + 16.0) - 1.75, abs(sp.x) - 22.8);
         float dWallS = max(abs(sp.y - 15.0) - 1.75, abs(sp.x) - 22.8);
         float dWallWE = max(abs(abs(sp.x) - 21.5) - 1.75, max(-17.0 - sp.y, sp.y - 16.0));
         float dMoss = min(min(dNorthRoad, dSanc), min(min(dWallN, dWallS), dWallWE));
         float wMoss = 1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.mossFeather[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.mossFeather[1].toFixed(2)}, dMoss + fbmEdge * ${TERRAIN_SPLAT_BLEND_CONFIG.mossFbmWeight.toFixed(2)});
         float rockSlope = smoothstep(0.75, 2.55, spy + (fbmMid - 0.5) * 0.75);
         wMoss = clamp(max(wMoss, rockSlope), 0.0, 1.0);

         // Normalized painterly terrain blend (grass -> dirt -> mossy stone -> cobble)
         vec3 splatCol = texGrass;
         splatCol = mix(splatCol, texDirt, wDirt * (1.0 - wCobble * 0.76));
         splatCol = mix(splatCol, texMoss, wMoss * (1.0 - wCobble * 0.58));
         splatCol = mix(splatCol, texCobble, wCobble);

         // Subtle coastal sand & seabed tinting (Saltmere Cove, pond bed, river bed, East Harbor)
         float southBeach = smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.southBeachRange[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.southBeachRange[1].toFixed(2)}, sp.y + fbmEdge * 1.85) * (1.0 - smoothstep(52.0, 70.0, abs(sp.x)));
         float sandMask = southBeach * (1.0 - wCobble * 0.85);
         // Warmer, lower-contrast sand keeps the river-mouth shore from blowing out
         // to a white edge under the twilight sun.
         vec3 sandCol = vec3(0.60, 0.51, 0.37) * (0.88 + fbmMid * 0.18);
         splatCol = mix(splatCol, sandCol, sandMask * 0.82);
         float waterBedMask = 1.0 - smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.waterBedRange[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.waterBedRange[1].toFixed(2)}, spy + (fbmMid - 0.5) * 0.1);
         vec3 bedCol = mix(vec3(0.11, 0.22, 0.26), vec3(0.26, 0.25, 0.21), smoothstep(-0.9, -0.06, spy));
         splatCol = mix(splatCol, bedCol, waterBedMask * 0.85);

         // Subtle luminance-derived micro-relief contrast (no extra normal/bump samplers!)
         float splatLuma = dot(splatCol, vec3(0.299, 0.587, 0.114));
         splatCol *= 0.90 + splatLuma * 0.28 + unusedUvKeep;

         // Shader-level foundation AO darkening beneath walls & major structures
         float aoDist = min(dWallN, min(dWallS, dWallWE));
         aoDist = min(aoDist, tpSdCircle(sp, vec2(0.0, 0.0), 2.35));
         aoDist = min(aoDist, tpSdBox(sp, vec2(-15.2, -9.8), vec2(2.35, 1.75)));
         aoDist = min(aoDist, tpSdBox(sp, vec2(11.6, 6.2), vec2(2.3, 1.8)));
         aoDist = min(aoDist, tpSdCircle(sp, vec2(-6.2, 11.2), 2.25));
         aoDist = min(aoDist, tpSdBox(sp, vec2(93.5, -5.5), vec2(4.9, 3.4)));
         aoDist = min(aoDist, tpSdBox(sp, vec2(93.5, 17.5), vec2(4.9, 3.4)));
         aoDist = min(aoDist, tpSdCircle(sp, vec2(102.0, 6.0), 2.55));
         aoDist = min(aoDist, tpSdCircle(sp, vec2(24.0, 33.0), 3.1));
         float foundationAo = mix(0.60, 1.0, smoothstep(${TERRAIN_SPLAT_BLEND_CONFIG.foundationAoRange[0].toFixed(2)}, ${TERRAIN_SPLAT_BLEND_CONFIG.foundationAoRange[1].toFixed(2)}, aoDist));
         splatCol *= foundationAo;

         diffuseColor.rgb = splatCol * mix(vec3(1.0), diffuseColor.rgb * 1.42, 0.28);
         float tpSplatRough = mix(0.91, 0.68, wCobble * 0.85 + waterBedMask * 0.45);
        `
      );
      fs = fs.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = clamp(tpSplatRough, 0.45, 0.96);`
      );
      shader.fragmentShader = fs;
    };
    terrainMat.customProgramCacheKey = () => 'tp_terrain_splat_v1';

    applyTwilightShader(terrainMat, { rimStrength: 0.24, shadowStrength: 0.16, celSpecular: 0.05 });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  private addRadialAoDisc(
    x: number,
    z: number,
    radiusX: number,
    radiusZ = radiusX,
    y = getTerrainHeight(x, z),
    opacity = 0.48
  ): THREE.Mesh {
    const disc = createContactShadowDisc(radiusX, radiusZ, opacity, false);
    disc.position.set(x, y + 0.022, z);
    disc.name = 'aoSkirt';
    disc.userData.isAoSkirt = true;
    this.aoSkirtMeshes.push(disc);
    this.scene.add(disc);
    return disc;
  }

  private addFoundationAoSkirt(
    x: number,
    z: number,
    width: number,
    depth: number,
    y = getTerrainHeight(x, z),
    rotY = 0,
    opacity = 0.46
  ): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(width, depth);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: getFoundationStripAoTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.02, z);
    mesh.rotation.y = rotY;
    mesh.renderOrder = 1;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.name = 'aoSkirt';
    mesh.userData.isAoSkirt = true;
    mesh.userData.isContactShadow = true;
    this.aoSkirtMeshes.push(mesh);
    this.scene.add(mesh);
    return mesh;
  }

  private registerKeepTerrainPatches(
    cobbleMat: THREE.MeshStandardMaterial,
    roadMat: THREE.MeshStandardMaterial,
    woodMat: THREE.MeshStandardMaterial,
    dirtMat: THREE.MeshStandardMaterial
  ): void {
    const edges = this.terrainEdges;

    const addPatch = (patch: TerrainEdgePatch): void => {
      edges.addPatch(patch);
      // Grass must stay off every paved (cobble/wood) surface; dirt paths and
      // lawn/meadow terrain remain valid scatter areas.
      if (patch.kind !== 'dirt') {
        if (patch.isDisc) {
          this.registerGrassKeepoutCircle(patch.centerX!, patch.centerZ!, patch.radius!);
        } else {
          this.registerGrassKeepoutRect(patch.minX, patch.maxX, patch.minZ, patch.maxZ);
        }
      }
    };

    // Keep courtyard: central disc plaza + N-S/E-W avenues + district pads.
    addPatch({
      id: 'keep_plaza',
      isDisc: true,
      centerX: 0,
      centerZ: 0,
      radius: 4.8,
      minX: -4.8,
      maxX: 4.8,
      minZ: -4.8,
      maxZ: 4.8,
      y: 0.05,
      kind: 'cobble',
      overlayColor: cobbleMat.color,
      feather: 2.2
    });
    addPatch({
      id: 'keep_north_road',
      minX: -2.2,
      maxX: 2.2,
      minZ: -17.25,
      maxZ: 16.25,
      y: 0.042,
      kind: 'cobble',
      overlayColor: roadMat.color,
      feather: 2.0
    });
    addPatch({
      id: 'keep_cross_road',
      minX: -20.75,
      maxX: 20.75,
      minZ: -2.2,
      maxZ: 2.2,
      y: 0.041,
      kind: 'cobble',
      overlayColor: roadMat.color,
      feather: 2.0
    });
    addPatch({
      id: 'keep_market_pad',
      minX: -20,
      maxX: -7,
      minZ: -13.55,
      maxZ: -2.05,
      y: 0.034,
      kind: 'cobble',
      overlayColor: cobbleMat.color,
      feather: 1.8
    });
    addPatch({
      id: 'keep_training_pad',
      minX: 7.5,
      maxX: 19.7,
      minZ: -13.55,
      maxZ: -2.05,
      y: 0.033,
      kind: 'cobble',
      overlayColor: roadMat.color,
      feather: 1.8
    });
    addPatch({
      id: 'keep_smithy_pad',
      minX: 7.5,
      maxX: 20.1,
      minZ: 2.3,
      maxZ: 12.9,
      y: 0.034,
      kind: 'cobble',
      overlayColor: cobbleMat.color,
      feather: 1.8
    });
    addPatch({
      id: 'keep_south_road',
      minX: -2.2,
      maxX: 2.2,
      minZ: 12.75,
      maxZ: 33.25,
      y: 0.01,
      kind: 'cobble',
      overlayColor: roadMat.color,
      feather: 2.0
    });

    // Dirt footpath through the Silverbrook Valley (central flattened section).
    addPatch({
      id: 'wilderness_dirt_path',
      minX: 50,
      maxX: 60,
      minZ: 14.8,
      maxZ: 16.8,
      y: 0.2,
      kind: 'dirt',
      overlayColor: dirtMat.color,
      feather: 1.8
    });

    // Wooden boardwalks: mill pond pier and the Saltmere Cove piers/wings.
    addPatch({
      id: 'keep_pond_pier',
      minX: -12.55,
      maxX: -8.55,
      minZ: 6.75,
      maxZ: 8.45,
      y: 0.27,
      kind: 'wood',
      overlayColor: woodMat.color,
      feather: 1.6,
      skirtAtOverlayTop: true
    });
    addPatch({
      id: 'cove_main_pier',
      minX: -2.2,
      maxX: 2.2,
      minZ: 30.8,
      maxZ: 52.8,
      y: 0.34,
      kind: 'wood',
      overlayColor: woodMat.color,
      feather: 2.0,
      skirtAtOverlayTop: true
    });
    addPatch({
      id: 'cove_west_wing',
      minX: -14.5,
      maxX: -1.9,
      minZ: 41.75,
      maxZ: 45.55,
      y: 0.34,
      kind: 'wood',
      overlayColor: woodMat.color,
      feather: 1.8,
      skirtAtOverlayTop: true
    });
    addPatch({
      id: 'cove_east_wing',
      minX: 1.9,
      maxX: 14.5,
      minZ: 43.75,
      maxZ: 47.55,
      y: 0.34,
      kind: 'wood',
      overlayColor: woodMat.color,
      feather: 1.8,
      skirtAtOverlayTop: true
    });
  }

  private registerGrassKeepoutRect(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): void {
    if (maxX <= minX || maxZ <= minZ) return;
    this.grassKeepouts.push({ minX, maxX, minZ, maxZ });
  }

  private registerGrassKeepoutCircle(x: number, z: number, radius: number): void {
    if (radius > 0) this.grassKeepouts.push({ x, z, radius });
  }

  private isGrassKeepoutHit(x: number, z: number): boolean {
    for (const k of this.grassKeepouts) {
      if ('minX' in k) {
        if (grassRectDistance(x, z, k) <= GRASS_CLEARANCE + GRASS_EPS) return true;
      } else if (Math.hypot(x - k.x, z - k.z) <= k.radius + GRASS_CLEARANCE + GRASS_EPS) {
        return true;
      }
    }
    return false;
  }

  private isGrassWaterAt(x: number, z: number, y: number): boolean {
    // Courtyard pond water plane.
    const pondD = Math.hypot((x - POND_CENTER_X) / 4.2, (z - POND_CENTER_Z) / 3.0);
    if (pondD < 1.18 && y <= 0.01) return true;
    // Silverbrook River channel.
  const riverX = getSilverbrookRiverCenterX(z);
  if (x > 46 && x < 63 && z > -115 && z < 75 && Math.abs(x - riverX) < 4.2 && y < -0.15) return true;
    // Saltmere Cove ocean (scoped to |x| <= 68).
    if (Math.abs(x) <= 68 && z > 31.2 && y <= -0.13) return true;
    // Eastern Harbor Sea east of the Dawnport waterfront.
    if (x > 160.5 && z >= -64 && z <= 76 && y <= -0.13) return true;
    return false;
  }

  private buildGrassKeepouts(): void {
    // Every registered collider (buildings, props, walls, trees, rocks, ...) is
    // a no-grass footprint; the 0.4u clearance is applied on lookup.
    for (const c of this.worldCollision.getColliders()) {
      if (c.kind === 'box') {
        const cos = Math.cos(c.rotY ?? 0);
        const sin = Math.sin(c.rotY ?? 0);
        const hx = Math.abs(c.halfW * cos) + Math.abs(c.halfD * sin);
        const hz = Math.abs(c.halfW * sin) + Math.abs(c.halfD * cos);
        this.registerGrassKeepoutRect(c.cx - hx, c.cx + hx, c.cz - hz, c.cz + hz);
      } else {
        this.registerGrassKeepoutCircle(c.x, c.z, c.radius);
      }
    }

    // Wooden decks, boardwalks and bridges are walkable surfaces, never grass.
    for (const d of this.worldCollision.getWalkableDecks()) {
      this.registerGrassKeepoutRect(d.minX, d.maxX, d.minZ, d.maxZ);
    }

    // Winding cobblestone Trade Road (cobble-colored terrain, no overlay patch).
    for (let x = 2; x <= 84; x += 1.25) {
      this.registerGrassKeepoutCircle(x, tradeRoadCenterZ(x), 2.25);
    }

    // Winding mossy flagstone path north from the North Gatehouse.
    for (let z = -17.5; z >= -58; z -= 3) {
      this.registerGrassKeepoutCircle(Math.sin((z + 16) * 0.09) * 3.0, z, 2.06);
    }

    // Dawnport compass plaza disc and road overlays (not terrain patches).
    this.registerGrassKeepoutCircle(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z, 11.4);
    this.registerGrassKeepoutRect(
      100.8 - 19,
      100.8 + 19,
      DAWNPORT_CENTER_Z - 3.1,
      DAWNPORT_CENTER_Z + 3.1
    );
    this.registerGrassKeepoutRect(
      DAWNPORT_CENTER_X - 3,
      DAWNPORT_CENTER_X + 3,
      DAWNPORT_CENTER_Z - 13,
      DAWNPORT_CENTER_Z + 13
    );

    // Cone-roof Dawnport buildings: collision boxes are smaller than the roofs.
    this.registerGrassKeepoutRect(93.5 - 3.8, 93.5 + 3.8, -5.5 - 2.8, -5.5 + 2.8);
    this.registerGrassKeepoutRect(93.5 - 3.85, 93.5 + 3.85, 17.5 - 2.9, 17.5 + 2.9);

    // Fishing huts have rotated roof cones; use a circular footprint per hut.
    for (const [hx, hz] of [
      [-9.6, 22.8],
      [-17.8, 26.8],
      [9.4, 22.5],
      [17.6, 26.2]
    ]) {
      this.registerGrassKeepoutCircle(hx, hz, 2.85);
    }

    // Keep bank/guildhall roof overhang.
    this.registerGrassKeepoutRect(-20.5, -15.5, -13.8, -10.2);
  }

  private buildInstancedGrass(): void {
    const tuftCount = 1800;
    // 5-blade curved tapered grass tuft with desaturated Twilight Princess olive/sage gradient
    const positions: number[] = [];
    const colors: number[] = [];
    const cBase = new THREE.Color('#2c3d25');
    const cMid = new THREE.Color('#3e5230');
    const cTip = new THREE.Color('#657546');

    const pushVert = (x: number, y: number, z: number, col: THREE.Color) => {
      positions.push(x, y, z);
      colors.push(col.r, col.g, col.b);
    };
    const bladeDefs: Array<[number, number, number, number, number]> = [
      [0, 0, 0.56, 0.036, 0.06],
      [-0.08, 0.03, 0.44, -0.14, 0.08],
      [0.08, -0.02, 0.46, 0.14, -0.05],
      [-0.04, -0.07, 0.38, -0.07, -0.12],
      [0.05, 0.07, 0.4, 0.09, 0.11]
    ];
    for (const [bx, bz, bh, tx, tz] of bladeDefs) {
      const mx = (bx + tx) * 0.42;
      const mz = (bz + tz) * 0.42;
      const my = bh * 0.52;
      const hw = 0.032;
      const mh = 0.019;
      // Lower quad (2 tris)
      pushVert(bx - hw, 0, bz, cBase);
      pushVert(bx + hw, 0, bz, cBase);
      pushVert(mx + mh, my, mz, cMid);
      pushVert(bx - hw, 0, bz, cBase);
      pushVert(mx + mh, my, mz, cMid);
      pushVert(mx - mh, my, mz, cMid);
      // Upper tapered tip tri
      pushVert(mx - mh, my, mz, cMid);
      pushVert(mx + mh, my, mz, cMid);
      pushVert(tx, bh, tz, cTip);
    }
    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    bladeGeo.computeVertexNormals();

    const bladeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#1b2615',
      emissiveIntensity: 0.4,
      roughness: 0.88,
      side: THREE.DoubleSide
    });
    applyTwilightShader(bladeMat, {
      rimStrength: 0.28,
      shadowStrength: 0.18,
      celSpecular: 0.04,
      windSway: { amplitude: 0.11, speed: 2.1, timeUniform: this.windTimeUniform }
    });

    const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftCount);
    inst.name = 'instancedGrass';
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const tints = ['#ffffff', '#dce4c8', '#cfd9be', '#e2dec4'];

    let placed = 0;
    let seed = 91;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const placeTuft = (gx: number, gz: number, scaleBias = 1.0): boolean => {
      if (placed >= tuftCount) return false;
      const y = getTerrainHeight(gx, gz);
      if (y < -0.08 || y > 1.35) return false;
      // Never spawn on water, paving, plazas, wooden walkways, building
      // footprints, or any collider/props. The 0.4u keep-out clearance is
      // enforced by the registry built in buildGrassKeepouts().
      if (this.isGrassWaterAt(gx, gz, y)) return false;
      if (this.isGrassKeepoutHit(gx, gz)) return false;
      dummy.position.set(gx, y - 0.025, gz);
      dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
      const sc = (0.62 + rand() * 0.72) * scaleBias;
      dummy.scale.set(sc, sc * (0.78 + rand() * 0.52), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      tint.set(tints[placed % tints.length]);
      inst.setColorAt(placed, tint);
      placed++;
      return true;
    };

    const scatterRegion = (
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      target: number,
      scaleBias = 1.0
    ): void => {
      const maxAttempts = Math.max(target * 160, 1600);
      let attempts = 0;
      while (placed < target && attempts < maxAttempts) {
        attempts++;
        const gx = minX + rand() * (maxX - minX);
        const gz = minZ + rand() * (maxZ - minZ);
        placeTuft(gx, gz, scaleBias);
      }
    };

    // Keep courtyard, inner meadows and the eastern approach toward Dawnport.
    scatterRegion(-40, 42, -20, 18, 650);
    // Northern Whisperwood forest floor (z ∈ [-58, -20]).
    scatterRegion(-40, 42, -58, -20, 400);
    // Dawnport expanded footprint; water, piers, roads, plazas and buildings
    // are all rejected by the keep-out registry above.
    scatterRegion(42, 160, -64, 76, 700);

    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    this.grassMesh = inst;
    this.scene.add(inst);
  }

  private buildBotanicalClusters(): void {
    // Reusable crossed-card geometry (2 intersecting vertical planes doubled with reversed winding
    // and FrontSide so Three.js NEVER flips normals downward on back faces!)
    const makeCrossedCardGeo = (w: number, h: number): THREE.BufferGeometry => {
      const hw = w * 0.5;
      const basePos: Array<[number, number, number]> = [
        // Card A (along X) front
        [-hw, 0, 0], [hw, 0, 0], [hw, h, 0],
        [-hw, 0, 0], [hw, h, 0], [-hw, h, 0],
        // Card A (along X) back (reversed winding -> still FrontSide!)
        [hw, 0, 0], [-hw, 0, 0], [hw, h, 0],
        [hw, h, 0], [-hw, 0, 0], [-hw, h, 0],
        // Card B (along Z) front
        [0, 0, -hw], [0, 0, hw], [0, h, hw],
        [0, 0, -hw], [0, h, hw], [0, h, -hw],
        // Card B (along Z) back (reversed winding -> still FrontSide!)
        [0, 0, hw], [0, 0, -hw], [0, h, hw],
        [0, h, hw], [0, 0, -hw], [0, h, -hw]
      ];
      const baseUv: Array<[number, number]> = [
        [0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1],
        [1, 0], [0, 0], [1, 1], [1, 1], [0, 0], [0, 1],
        [0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1],
        [1, 0], [0, 0], [1, 1], [1, 1], [0, 0], [0, 1]
      ];
      const posArr = new Float32Array(basePos.length * 3);
      const uvArr = new Float32Array(baseUv.length * 2);
      const normArr = new Float32Array(basePos.length * 3);
      for (let i = 0; i < basePos.length; i++) {
        posArr[i * 3] = basePos[i][0];
        posArr[i * 3 + 1] = basePos[i][1];
        posArr[i * 3 + 2] = basePos[i][2];
        uvArr[i * 2] = baseUv[i][0];
        uvArr[i * 2 + 1] = baseUv[i][1];
        // Upward-biased painterly normal on every single vertex (both sides face sky!)
        const yNorm = basePos[i][1] > h * 0.5 ? 0.96 : 0.84;
        const nLen = Math.hypot(0.18, yNorm);
        normArr[i * 3] = (i < 12 ? 0.14 : 0.0) / nLen;
        normArr[i * 3 + 1] = yNorm / nLen;
        normArr[i * 3 + 2] = (i >= 12 ? 0.14 : 0.0) / nLen;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      return geo;
    };

    const makeBotanicalMat = (
      kind: 'wildflower' | 'fern' | 'grass_cluster',
      fallbackTint: string,
      swayAmp: number,
      swaySpeed: number
    ): THREE.MeshStandardMaterial => {
      const tex = this.textures.getFoliage(kind);
      const mat = new THREE.MeshStandardMaterial({
        color: tex ? '#ffffff' : fallbackTint,
        emissive: new THREE.Color(fallbackTint).multiplyScalar(0.32),
        emissiveIntensity: 0.42,
        roughness: 0.86,
        metalness: 0.0,
        side: THREE.FrontSide,
        ...(tex ? { map: tex, alphaTest: 0.34, transparent: false } : {})
      });
      applyTwilightShader(mat, {
        rimStrength: 0.3,
        shadowStrength: 0.16,
        celSpecular: 0.04,
        windSway: { amplitude: swayAmp, speed: swaySpeed, timeUniform: this.windTimeUniform }
      });
      return mat;
    };

    const isBlockedForBotanicals = (x: number, z: number): boolean => {
      const y = getTerrainHeight(x, z);
      if (y < -0.02 || y > 1.55) return true;
      // Water channels & docks
      if (Math.hypot((x - POND_CENTER_X) / 4.2, (z - POND_CENTER_Z) / 3.0) < 1.05) return true;
      if (Math.abs(x) <= 68 && z > 20.5) return true;
      if (x > 118.8 && z >= -26 && z <= 38) return true;
      const riverX = getSilverbrookRiverCenterX(z);
      if (x > 46 && x < 63 && z > -115 && z < 75 && Math.abs(x - riverX) < 4.5) return true;
      if (isOnCoastalDock(x, z) || isOnRiverBridge(x, z) || isOnDawnportDock(x, z)) return true;
      // Main walkable cobblestone centers & fenced Keep courtyards kept clear
      if (Math.hypot(x, z) < 5.1) return true;
      if (Math.abs(x) < 2.5 && z > -16.5 && z < 15.5) return true;
      if (Math.abs(z) < 2.5 && Math.abs(x) < 22.0) return true;
      // Market NW, Training/Pasture NE, Smithy SE cobblestone courtyards
      if (x > -20.1 && x < -6.9 && z > -13.7 && z < -1.9) return true;
      if (x > 7.1 && x < 20.0 && z > -13.8 && z < -1.8) return true;
      if (x > 7.1 && x < 20.2 && z > 2.2 && z < 13.0) return true;
      // Dawnport plaza & streets
      if (Math.hypot(x - DAWNPORT_CENTER_X, z - DAWNPORT_CENTER_Z) < 11.4) return true;
      if (x > 82 && x < 119.5 && Math.abs(z - DAWNPORT_CENTER_Z) < 3.4) return true;
      if (Math.abs(x - DAWNPORT_CENTER_X) < 3.3 && z > -7.5 && z < 19.5) return true;
      // Inside curtain wall footprints or building interiors
      if (Math.abs(z - NORTH_WALL_Z) < 0.9 && Math.abs(x) > GATE_ARCH_HALF_W && Math.abs(x) < KEEP_HALF_X + 0.4) return true;
      if (Math.abs(z - SOUTH_WALL_Z) < 0.9 && Math.abs(x) > SOUTH_ARCH_HALF_W && Math.abs(x) < KEEP_HALF_X + 0.4) return true;
      if (Math.abs(Math.abs(x) - KEEP_HALF_X) < 0.9 && z > NORTH_WALL_Z && z < SOUTH_WALL_Z) return true;
      if (x > -17.6 && x < -12.8 && z > -11.6 && z < -8.0) return true;
      if (x > 9.4 && x < 13.8 && z > 4.6 && z < 7.8) return true;
      if (x > 88.6 && x < 98.4 && z > -8.9 && z < -2.1) return true;
      if (x > 88.6 && x < 98.4 && z > 14.1 && z < 20.9) return true;
      return false;
    };

    const scatter = (
      name: string,
      mesh: THREE.InstancedMesh,
      maxCount: number,
      seedInit: number,
      tints: string[],
      minScale: number,
      maxScale: number,
      sampler: (i: number, rand: () => number) => [number, number] | null
    ): THREE.InstancedMesh => {
      mesh.name = name;
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let placed = 0;
      let s = seedInit >>> 0;
      const rand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let attempt = 0; attempt < maxCount * 4 && placed < maxCount; attempt++) {
        const pt = sampler(attempt, rand);
        if (!pt) continue;
        const [x, z] = pt;
        if (isBlockedForBotanicals(x, z)) continue;
        const y = getTerrainHeight(x, z);
        const sc = minScale + rand() * (maxScale - minScale);
        dummy.position.set(x, y - 0.03, z);
        dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
        dummy.scale.set(sc, sc * (0.85 + rand() * 0.35), sc);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed, dummy.matrix);
        tint.set(tints[placed % tints.length]);
        mesh.setColorAt(placed, tint);
        placed++;
      }
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };

    const trees = this.treeAnchorPositions;
    const boulders = this.boulderAnchorPositions;

    // 1. Instanced Tall Grass Clusters (~620) around wall foundations, tree roots, boulders & river/pond banks
    const grassClusterMax = 620;
    const grassClusterInst = new THREE.InstancedMesh(
      makeCrossedCardGeo(0.76, 0.72),
      makeBotanicalMat('grass_cluster', '#52663b', 0.095, 2.0),
      grassClusterMax
    );
    this.grassClusterMesh = scatter(
      'instancedGrassClusters',
      grassClusterInst,
      grassClusterMax,
      4409,
      ['#e8ebd6', '#d8e0c5', '#c9d4b4', '#efe9cf'],
      0.72,
      1.28,
      (i, rand) => {
        const mode = i % 5;
        if (mode === 0 && trees.length > 0) {
          const [tx, tz, ts] = trees[Math.floor(rand() * trees.length)];
          const a = rand() * Math.PI * 2;
          const r = 0.55 + rand() * (1.25 * Math.max(0.8, ts));
          return [tx + Math.cos(a) * r, tz + Math.sin(a) * r];
        }
        if (mode === 1 && boulders.length > 0) {
          const [bx, bz, bs] = boulders[Math.floor(rand() * boulders.length)];
          const a = rand() * Math.PI * 2;
          const r = bs * (0.92 + rand() * 0.65);
          return [bx + Math.cos(a) * r, bz + Math.sin(a) * r];
        }
        if (mode === 2) {
          // Keep wall foundation strips (inner & outer)
          const wallPick = Math.floor(rand() * 4);
          if (wallPick === 0) return [(rand() - 0.5) * 41, NORTH_WALL_Z + (rand() > 0.5 ? 1.15 : -1.25) + (rand() - 0.5) * 0.65];
          if (wallPick === 1) return [(rand() - 0.5) * 41, SOUTH_WALL_Z + (rand() > 0.5 ? -1.15 : 1.25) + (rand() - 0.5) * 0.65];
          const side = wallPick === 2 ? -1 : 1;
          return [side * (KEEP_HALF_X - (rand() > 0.5 ? 1.15 : -1.25) + (rand() - 0.5) * 0.6), -14.5 + rand() * 28.5];
        }
        if (mode === 3) {
          // Pond shoreline & Silverbrook riverbanks
          if (rand() > 0.45) {
            const z = -42 + rand() * 72;
            const side = rand() > 0.5 ? 1 : -1;
            return [getSilverbrookRiverCenterX(z) + side * (4.7 + rand() * 2.4), z];
          }
          const a = rand() * Math.PI * 2;
          const pr = 1.08 + rand() * 0.34;
          return [POND_CENTER_X + Math.cos(a) * 4.2 * pr, POND_CENTER_Z + Math.sin(a) * 3.0 * pr];
        }
        // Dawnport outskirts & courtyard grassy borders
        if (rand() > 0.55) {
          const a = rand() * Math.PI * 2;
          const r = 11.2 + rand() * 7.5;
          return [DAWNPORT_CENTER_X + Math.cos(a) * r, DAWNPORT_CENTER_Z + Math.sin(a) * r];
        }
        return [(rand() - 0.5) * 38, -14 + rand() * 26];
      }
    );

    // 2. Instanced Woodland Ferns (~380) concentrated under tree roots, Whisperwood floor, boulders & shady wall bases
    const fernMax = 380;
    const fernInst = new THREE.InstancedMesh(
      makeCrossedCardGeo(0.92, 0.68),
      makeBotanicalMat('fern', '#3e5230', 0.075, 1.65),
      fernMax
    );
    this.fernMesh = scatter(
      'instancedFerns',
      fernInst,
      fernMax,
      7127,
      ['#dde4ce', '#c9d6b6', '#e6e8d4', '#b8c9a8'],
      0.75,
      1.32,
      (i, rand) => {
        const mode = i % 4;
        if (mode < 2 && trees.length > 0) {
          const [tx, tz, ts] = trees[Math.floor(rand() * trees.length)];
          const a = rand() * Math.PI * 2;
          const r = 0.65 + rand() * (1.5 * Math.max(0.85, ts));
          return [tx + Math.cos(a) * r, tz + Math.sin(a) * r];
        }
        if (mode === 2 && boulders.length > 0) {
          const [bx, bz, bs] = boulders[Math.floor(rand() * boulders.length)];
          const a = rand() * Math.PI * 2;
          const r = bs * (1.0 + rand() * 0.8);
          return [bx + Math.cos(a) * r, bz + Math.sin(a) * r];
        }
        // Shady Whisperwood floor & Keep SW grove
        if (rand() > 0.35) {
          return [(rand() - 0.5) * 62, -17.5 - rand() * 38];
        }
        return [-19.5 + rand() * 14.5, 2.8 + rand() * 11.2];
      }
    );

    // 3. Instanced Wildflowers (~420) framing meadows, Keep/Dawnport edges, pond & river banks
    const flowerMax = 420;
    const flowerInst = new THREE.InstancedMesh(
      makeCrossedCardGeo(0.74, 0.72),
      makeBotanicalMat('wildflower', '#8b8352', 0.088, 2.2),
      flowerMax
    );
    this.wildflowerMesh = scatter(
      'instancedWildflowers',
      flowerInst,
      flowerMax,
      8831,
      ['#f2ebd6', '#e6dfc5', '#e4d8ec', '#e8d7bd'],
      0.7,
      1.22,
      (i, rand) => {
        const mode = i % 4;
        if (mode === 0) {
          // Keep wall & buttress borders
          const side = rand() > 0.5 ? 1 : -1;
          return rand() > 0.5
            ? [side * (KEEP_HALF_X - 1.35 - rand() * 1.4), -13.5 + rand() * 26.5]
            : [(rand() - 0.5) * 38, side > 0 ? NORTH_WALL_Z + 1.25 + rand() * 1.4 : SOUTH_WALL_Z - 1.25 - rand() * 1.4];
        }
        if (mode === 1) {
          // Pond shoreline & Silverbrook meadow banks
          if (rand() > 0.45) {
            const z = -26 + rand() * 48;
            const side = rand() > 0.5 ? 1 : -1;
            return [getSilverbrookRiverCenterX(z) + side * (5.2 + rand() * 4.5), z];
          }
          const a = rand() * Math.PI * 2;
          const pr = 1.15 + rand() * 0.45;
          return [POND_CENTER_X + Math.cos(a) * 4.2 * pr, POND_CENTER_Z + Math.sin(a) * 3.0 * pr];
        }
        if (mode === 2 && trees.length > 0) {
          const [tx, tz, ts] = trees[Math.floor(rand() * trees.length)];
          const a = rand() * Math.PI * 2;
          const r = 1.0 + rand() * (1.8 * Math.max(0.85, ts));
          return [tx + Math.cos(a) * r, tz + Math.sin(a) * r];
        }
        // Dawnport town outskirts & Keep courtyard grassy borders
        if (rand() > 0.5) {
          const a = rand() * Math.PI * 2;
          const r = 11.4 + rand() * 6.5;
          return [DAWNPORT_CENTER_X + Math.cos(a) * r, DAWNPORT_CENTER_Z + Math.sin(a) * r];
        }
        return [(rand() - 0.5) * 34, -13 + rand() * 24];
      }
    );
  }

  private buildPhase4GroundStorytelling(): void {
    // 1. Mossy stepping stones along dirt-to-cobble transitions, pond shore & Silverbrook banks
    // Explicitly non-blocking (no collision circles, raycast disabled).
    const stoneClusters: Array<{ name: string; points: Array<[number, number]>; seed: number }> = [
      {
        name: 'steppingStones_eastGate',
        seed: 401,
        points: [
          [22.4, -0.5], [23.3, 0.25], [24.2, -0.35], [25.1, 0.2], [25.9, -0.2]
        ]
      },
      {
        name: 'steppingStones_southGate',
        seed: 402,
        points: [
          [-0.45, 15.8], [0.4, 16.55], [-0.3, 17.4], [0.45, 18.2], [-0.15, 19.05]
        ]
      },
      {
        name: 'steppingStones_pondShore',
        seed: 403,
        points: [
          [POND_CENTER_X + 4.35, POND_CENTER_Z - 1.35],
          [POND_CENTER_X + 4.75, POND_CENTER_Z - 0.45],
          [POND_CENTER_X + 4.55, POND_CENTER_Z + 0.55],
          [POND_CENTER_X + 3.9, POND_CENTER_Z + 1.45]
        ]
      },
      {
        name: 'steppingStones_silverbrookWest',
        seed: 404,
        points: [
          [48.2, 15.4], [49.1, 15.95], [49.95, 15.55]
        ]
      },
      {
        name: 'steppingStones_silverbrookEast',
        seed: 405,
        points: [
          [59.8, 15.6], [60.75, 16.1], [61.65, 15.55]
        ]
      }
    ];

    for (const cluster of stoneClusters) {
      const stones = createMossySteppingStones({
        name: cluster.name,
        points: cluster.points,
        seed: cluster.seed,
        getHeight: getTerrainHeight
      });
      this.phase4Props.push(stones);
      this.scene.add(stones);
    }

    // 2. Low painterly lawn wildflower field strictly on non-path lawns
    const isExcludedForLawnFlowers = (x: number, z: number, y: number): boolean => {
      if (y < 0.02 || y > 1.35) return true;
      if (this.isGrassWaterAt(x, z, y)) return true;
      if (this.isGrassKeepoutHit(x, z)) return true;
      // Extra path/road/plaza/pasture/dock safety margin
      if (Math.hypot(x, z) < 5.6) return true;
      if (Math.abs(x) < 3.0 && z > -17.0 && z < 33.5) return true;
      if (Math.abs(z) < 3.0 && Math.abs(x) < 23.0) return true;
      // East Trade Road band
      const tradeZ =
        x < 50 ? -4.0 * Math.max(0, Math.min(1, (x - 22) / 24)) : -4.0 + 10.0 * Math.max(0, Math.min(1, (x - 58) / 24));
      if (x >= 20.0 && x <= 84.0 && Math.abs(z - tradeZ) < 3.2) return true;
      // South footbridge path
      if (x >= 41.0 && x <= 69.0 && Math.abs(z - 15.8) < 2.6) return true;
      // Keep NW market, NE pasture/training, SE smithy courtyards
      if (x > -20.5 && x < -6.5 && z > -14.2 && z < -1.5) return true;
      if (x > 6.6 && x < 20.5 && z > -14.2 && z < -1.4) return true;
      if (x > 6.6 && x < 20.8 && z > 1.8 && z < 13.4) return true;
      if (isOnCoastalDock(x, z) || isOnRiverBridge(x, z) || isOnDawnportDock(x, z)) return true;
      // Pond & Silverbrook banks margin
      if (Math.hypot((x - POND_CENTER_X) / 4.6, (z - POND_CENTER_Z) / 3.4) < 1.08) return true;
      const rx = getSilverbrookRiverCenterX(z);
      if (x > 45 && x < 64 && z > -115 && z < 75 && Math.abs(x - rx) < 4.9) return true;
      // Dawnport paved plaza/roads
      if (Math.hypot(x - DAWNPORT_CENTER_X, z - DAWNPORT_CENTER_Z) < 12.2) return true;
      // Whisperwood north road
      const northX = Math.sin((z + 16.0) * 0.09) * 3.0;
      if (z < -15.0 && z > -61.0 && Math.abs(x - northX) < 2.8) return true;
      return false;
    };

    this.lawnWildflowerMesh = createLawnWildflowerField({
      seed: 6197,
      timeUniform: this.windTimeUniform,
      getHeight: getTerrainHeight,
      isExcluded: isExcludedForLawnFlowers,
      regions: [
        // Keep SW meadow lawn (south & west of pond)
        { minX: -19.5, maxX: -4.2, minZ: 3.0, maxZ: 13.5, count: 65 },
        // Silverbrook Valley west meadows
        { minX: 25.0, maxX: 46.0, minZ: -16.5, maxZ: 12.0, count: 120 },
        // Silverbrook Valley east meadows & riverbank lawns
        { minX: 61.5, maxX: 79.0, minZ: -16.0, maxZ: 13.0, count: 110 },
        // Whisperwood sunlit forest clearings
        { minX: -24.0, maxX: 24.0, minZ: -44.0, maxZ: -19.5, count: 95 }
      ]
    });
    this.scene.add(this.lawnWildflowerMesh);
  }

  private buildWorld(): void {
    const masonryLong = this.textures.getRepeat('masonry', 6, 1.4);
    const masonrySide = this.textures.getRepeat('masonry', 4.5, 1.2);
    const masonryBlock = this.textures.getRepeat('masonry', 1.5, 1.5);
    const timberPlank = this.textures.getRepeat('timber', 2, 1);
    const timberDock = this.textures.getRepeat('timber', 1, 2);
    const barkTex = this.textures.getRepeat('bark', 1, 2);
    const slateRoof = this.textures.getRepeat('slate', 2.4, 1.6);
    const runesTex = this.textures.getRepeat('runes', 1, 1.6);
    const fabricTex = this.textures.getRepeat('fabric', 2, 2);

    const nScale = (sx: number, sy = sx) => new THREE.Vector2(sx, sy);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#988b78',
      roughness: 0.86,
      ...(masonryBlock.map ? { map: masonryBlock.map } : {}),
      ...(masonryBlock.normalMap ? { normalMap: masonryBlock.normalMap, normalScale: nScale(1.0) } : {}),
      ...(masonryBlock.bumpMap ? { bumpMap: masonryBlock.bumpMap, bumpScale: 0.06 } : {}),
      ...(masonryBlock.roughnessMap ? { roughnessMap: masonryBlock.roughnessMap } : {})
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#786e62',
      roughness: 0.89,
      ...(masonryLong.map ? { map: masonryLong.map } : {}),
      ...(masonryLong.normalMap ? { normalMap: masonryLong.normalMap, normalScale: nScale(1.05) } : {}),
      ...(masonryLong.bumpMap ? { bumpMap: masonryLong.bumpMap, bumpScale: 0.07 } : {}),
      ...(masonryLong.roughnessMap ? { roughnessMap: masonryLong.roughnessMap } : {})
    });
    const sideWallStoneMat = new THREE.MeshStandardMaterial({
      color: '#83776a',
      roughness: 0.88,
      ...(masonrySide.map ? { map: masonrySide.map } : {}),
      ...(masonrySide.normalMap ? { normalMap: masonrySide.normalMap, normalScale: nScale(0.95) } : {}),
      ...(masonrySide.bumpMap ? { bumpMap: masonrySide.bumpMap, bumpScale: 0.06 } : {}),
      ...(masonrySide.roughnessMap ? { roughnessMap: masonrySide.roughnessMap } : {})
    });
    // Color-only references for registerKeepTerrainPatches (visible roads render via the terrain splat shader).
    const cobbleMat = new THREE.MeshStandardMaterial({ color: '#b8a890', roughness: 0.9 });
    const roadMat = new THREE.MeshStandardMaterial({ color: '#aa9a82', roughness: 0.9 });
    const dirtMat = new THREE.MeshStandardMaterial({ color: '#9c8669', roughness: 0.96, metalness: 0 });
    const plasterMat = new THREE.MeshStandardMaterial({
      color: '#c7b699',
      roughness: 0.9,
      ...(fabricTex.map ? { map: fabricTex.map } : {}),
      ...(fabricTex.normalMap ? { normalMap: fabricTex.normalMap, normalScale: nScale(0.6) } : {}),
      ...(fabricTex.bumpMap ? { bumpMap: fabricTex.bumpMap, bumpScale: 0.04 } : {}),
      ...(fabricTex.roughnessMap ? { roughnessMap: fabricTex.roughnessMap } : {})
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#69462a',
      roughness: 0.86,
      ...(timberPlank.map ? { map: timberPlank.map } : {}),
      ...(timberPlank.normalMap ? { normalMap: timberPlank.normalMap, normalScale: nScale(0.9) } : {}),
      ...(timberPlank.bumpMap ? { bumpMap: timberPlank.bumpMap, bumpScale: 0.06 } : {}),
      ...(timberPlank.roughnessMap ? { roughnessMap: timberPlank.roughnessMap } : {})
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: '#442d1b',
      roughness: 0.89,
      ...(timberDock.map ? { map: timberDock.map } : {}),
      ...(timberDock.normalMap ? { normalMap: timberDock.normalMap, normalScale: nScale(0.9) } : {}),
      ...(timberDock.bumpMap ? { bumpMap: timberDock.bumpMap, bumpScale: 0.05 } : {}),
      ...(timberDock.roughnessMap ? { roughnessMap: timberDock.roughnessMap } : {})
    });
    const barkMat = new THREE.MeshStandardMaterial({
      color: '#523722',
      roughness: 0.92,
      ...(barkTex.map ? { map: barkTex.map } : {}),
      ...(barkTex.normalMap ? { normalMap: barkTex.normalMap, normalScale: nScale(1.15) } : {}),
      ...(barkTex.bumpMap ? { bumpMap: barkTex.bumpMap, bumpScale: 0.09 } : {}),
      ...(barkTex.roughnessMap ? { roughnessMap: barkTex.roughnessMap } : {})
    });
    const roofSlateMat = new THREE.MeshStandardMaterial({
      color: '#615c75',
      roughness: 0.86,
      ...(slateRoof.map ? { map: slateRoof.map } : {}),
      ...(slateRoof.normalMap ? { normalMap: slateRoof.normalMap, normalScale: nScale(1.0) } : {}),
      ...(slateRoof.bumpMap ? { bumpMap: slateRoof.bumpMap, bumpScale: 0.06 } : {}),
      ...(slateRoof.roughnessMap ? { roughnessMap: slateRoof.roughnessMap } : {})
    });
    const runeStoneMat = new THREE.MeshStandardMaterial({
      color: '#8d96aa',
      roughness: 0.82,
      metalness: 0.08,
      emissive: '#0c4a6e',
      emissiveIntensity: 0.85,
      ...(runesTex.map ? { map: runesTex.map, emissiveMap: runesTex.map } : {}),
      ...(runesTex.normalMap ? { normalMap: runesTex.normalMap, normalScale: nScale(1.2) } : {}),
      ...(runesTex.bumpMap ? { bumpMap: runesTex.bumpMap, bumpScale: 0.08 } : {}),
      ...(runesTex.roughnessMap ? { roughnessMap: runesTex.roughnessMap } : {})
    });

    for (const m of [stoneMat, darkStoneMat, sideWallStoneMat, plasterMat, woodMat, darkWoodMat, barkMat, roofSlateMat, runeStoneMat]) {
      applyTwilightShader(m, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.05 });
    }

    const makeFoliageMat = (
      kind: 'oak' | 'pine' | 'willow' | 'yew',
      tint: string,
      swayAmp: number,
      swaySpeed: number,
      forceTint = false
    ): THREE.MeshStandardMaterial => {
      const tex = this.textures.getFoliage(kind);
      const mat = new THREE.MeshStandardMaterial({
        color: tex && !forceTint ? '#dce0d2' : tint,
        roughness: 0.88,
        side: THREE.DoubleSide,
        depthWrite: true,
        ...(tex ? { map: tex, alphaTest: 0.28, transparent: true } : {})
      });
      applyTwilightShader(mat, {
        rimStrength: 0.34,
        shadowStrength: 0.18,
        celSpecular: 0.06,
        windSway: { amplitude: swayAmp, speed: swaySpeed, timeUniform: this.windTimeUniform }
      });
      return mat;
    };

    const pineMat = makeFoliageMat('pine', '#2c3d25', 0.045, 1.35);
    const oakLeafMat = makeFoliageMat('oak', '#3e5230', 0.05, 1.5);
    const willowMat = makeFoliageMat('willow', '#52663b', 0.065, 1.85);
    const yewMat = makeFoliageMat('yew', '#2c3d25', 0.04, 1.25);
    const mapleLeafMat = makeFoliageMat('oak', '#a8522b', 0.055, 1.6, true);

    const makeClusterFoliageMat = (tint: string, swayAmp: number, swaySpeed: number): THREE.MeshStandardMaterial => {
      const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.88, metalness: 0.02 });
      applyTwilightShader(mat, {
        rimStrength: 0.32,
        shadowStrength: 0.18,
        celSpecular: 0.06,
        windSway: { amplitude: swayAmp, speed: swaySpeed, timeUniform: this.windTimeUniform }
      });
      return mat;
    };
    const pineClusterMat = makeClusterFoliageMat('#2c4028', 0.032, 1.25);
    const oakClusterMat = makeClusterFoliageMat('#3e5430', 0.038, 1.4);
    const willowClusterMat = makeClusterFoliageMat('#4f663b', 0.045, 1.65);
    const yewClusterMat = makeClusterFoliageMat('#253924', 0.028, 1.2);
    const mapleClusterMat = makeClusterFoliageMat('#9e4c2a', 0.04, 1.5);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#cfa346', metalness: 0.36, roughness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.38, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#272a33', metalness: 0.34, roughness: 0.82 });
    applyTwilightShader(goldMat, { rimStrength: 0.34, shadowStrength: 0.16, celSpecular: 0.12 });
    applyTwilightShader(steelMat, { rimStrength: 0.32, shadowStrength: 0.16, celSpecular: 0.11 });
    applyTwilightShader(ironMat, { rimStrength: 0.28, shadowStrength: 0.18, celSpecular: 0.08 });

    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffc66b',
      emissive: '#ff7b1c',
      emissiveIntensity: clampEmissiveIntensity(2.45),
      roughness: 0.28
    });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe09c',
      emissive: '#ffaa38',
      emissiveIntensity: clampEmissiveIntensity(2.35),
      roughness: 0.22
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#0ea5e9',
      emissiveIntensity: clampEmissiveIntensity(2.1),
      roughness: 0.16,
      metalness: 0.32,
      flatShading: true
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#06b6d4',
      emissiveIntensity: clampEmissiveIntensity(1.95),
      roughness: 0.22
    });

    const castShadowMesh = (mesh: THREE.Mesh, receive = true) => {
      mesh.castShadow = true;
      mesh.receiveShadow = receive;
      return mesh;
    };

    // 1. Sculpted Organic Splat-Blended Terrain (no harsh rectangular/cylindrical road overlay boxes!)
    this.groundMesh = this.buildSculptedTerrain();
    this.scene.add(this.groundMesh);

    this.terrainEdges = new TerrainEdgeBlender({
      featherWidth: 1.9,
      noiseAmount: 1.15,
      noiseScale: 0.3,
      splatStrength: 0.62,
      splatFalloff: 1.85,
      surfaceFilter: (_x, _z, y) => y > -0.08,
      // SceneShell.buildInstancedGrass performs the grass scatter with full
      // paved/building keep-out filtering. The edge blender's border scatter
      // would place tufts as close as 0.2u from paved surfaces, so it is disabled.
      scatter: false
    });

    // Central Sculpted Multi-Tier Stone Fountain & Glowing Arcane Lodestone (`(0, 0)`)
    const centralFountain = createSculptedFountain({
      stoneMat,
      darkStoneMat,
      radius: 2.15,
      tiers: 2
    });
    const fountainGroup = centralFountain.group;
    fountainGroup.position.set(0, 0, 0);
    this.addRadialAoDisc(0, 0, 2.95, 2.95, 0, 0.52);
    const fWater = createWaterMesh({
      width: centralFountain.basinWaterDiameter,
      depth: centralFountain.basinWaterDiameter,
      segments: 12,
      deepColor: '#0e3650',
      shallowColor: '#256c8a',
      foamColor: '#b7d4e2',
      sunColor: '#ffbe6b',
      twilightColor: '#352b6b',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR,
      normalMap: this.textures.getWaterNormal(1, 1)
    });
    fWater.position.y = centralFountain.basinWaterY;
    this.fountainWaterMesh = fWater;
    const lodestone = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
    lodestone.scale.set(0.75, 1.55, 0.75);
    lodestone.position.y = 2.48;
    this.lodestoneCrystal = lodestone;
    const fLight = new THREE.PointLight('#5ce1ff', 2.8, 14);
    fLight.position.set(0, 2.55, 0);
    fountainGroup.add(fWater, lodestone, fLight);
    this.scene.add(fountainGroup);
    this.addGlowHalo(new THREE.Vector3(0, 2.48, 0), '#67e8f9', 2.2, 0.5);
    this.worldCollision.addCircle(0, 0, 2.22, 'fountain', 'central_fountain');

    // 2. Enlarged Oakhaven Keep Stone Curtain Walls (43 x 31 units, ~1,333 sq u)
    const northWallSegW = KEEP_HALF_X - GATE_ARCH_HALF_W; // 18.3u each side
    const leftBackX = -(GATE_ARCH_HALF_W + northWallSegW * 0.5);
    const rightBackX = GATE_ARCH_HALF_W + northWallSegW * 0.5;
    const leftBackWall = createCurtainWallSegment({
      length: northWallSegW,
      height: 4.4,
      thickness: 1.5,
      axis: 'x',
      stoneMat,
      darkStoneMat,
      buttressSpacing: 6.1,
      merlonSpacing: 2.6,
      buttressSide: 'both'
    });
    leftBackWall.position.set(leftBackX, 0, NORTH_WALL_Z);
    const rightBackWall = createCurtainWallSegment({
      length: northWallSegW,
      height: 4.4,
      thickness: 1.5,
      axis: 'x',
      stoneMat,
      darkStoneMat,
      buttressSpacing: 6.1,
      merlonSpacing: 2.6,
      buttressSide: 'both'
    });
    rightBackWall.position.set(rightBackX, 0, NORTH_WALL_Z);
    this.scene.add(leftBackWall, rightBackWall);
    this.addFoundationAoSkirt(leftBackX, NORTH_WALL_Z, northWallSegW + 1.4, 3.6, 0, 0, 0.5);
    this.addFoundationAoSkirt(rightBackX, NORTH_WALL_Z, northWallSegW + 1.4, 3.6, 0, 0, 0.5);
    this.worldCollision.addBox(leftBackX, NORTH_WALL_Z, northWallSegW * 0.5, 0.85, 'keep_wall', 0, 'north_wall_w');
    this.worldCollision.addBox(rightBackX, NORTH_WALL_Z, northWallSegW * 0.5, 0.85, 'keep_wall', 0, 'north_wall_e');

    const sideWallLen = SOUTH_WALL_Z - NORTH_WALL_Z; // 31.0u
    const sideWallMidZ = (SOUTH_WALL_Z + NORTH_WALL_Z) * 0.5;
    const leftWall = createCurtainWallSegment({
      length: sideWallLen,
      height: 3.8,
      thickness: 1.5,
      axis: 'z',
      stoneMat,
      darkStoneMat: sideWallStoneMat,
      buttressSpacing: 6.2,
      merlonSpacing: 2.8,
      buttressSide: 'both'
    });
    leftWall.position.set(-KEEP_HALF_X, 0, sideWallMidZ);
    this.scene.add(leftWall);
    this.addFoundationAoSkirt(-KEEP_HALF_X, sideWallMidZ, 3.6, sideWallLen + 1.2, 0, 0, 0.5);
    this.worldCollision.addBox(-KEEP_HALF_X, sideWallMidZ, 0.85, sideWallLen * 0.5, 'keep_wall', 0, 'west_wall');

    // East wall split open at z = 0 for the Silverbrook Valley Trade Gatehouse Arch
    const eastSegNLen = -EAST_ARCH_HALF_W - NORTH_WALL_Z; // 12.8u
    const eastSegNMidZ = NORTH_WALL_Z + eastSegNLen * 0.5;
    const eastWallN = createCurtainWallSegment({
      length: eastSegNLen,
      height: 3.8,
      thickness: 1.5,
      axis: 'z',
      stoneMat,
      darkStoneMat: sideWallStoneMat,
      buttressSpacing: 6.0,
      merlonSpacing: 2.8,
      buttressSide: 'both'
    });
    eastWallN.position.set(KEEP_HALF_X, 0, eastSegNMidZ);
    const eastSegSLen = SOUTH_WALL_Z - EAST_ARCH_HALF_W; // 11.8u
    const eastSegSMidZ = EAST_ARCH_HALF_W + eastSegSLen * 0.5;
    const eastWallS = createCurtainWallSegment({
      length: eastSegSLen,
      height: 3.8,
      thickness: 1.5,
      axis: 'z',
      stoneMat,
      darkStoneMat: sideWallStoneMat,
      buttressSpacing: 5.9,
      merlonSpacing: 2.8,
      buttressSide: 'both'
    });
    eastWallS.position.set(KEEP_HALF_X, 0, eastSegSMidZ);
    this.scene.add(eastWallN, eastWallS);
    this.addFoundationAoSkirt(KEEP_HALF_X, eastSegNMidZ, 3.6, eastSegNLen + 1.0, 0, 0, 0.5);
    this.addFoundationAoSkirt(KEEP_HALF_X, eastSegSMidZ, 3.6, eastSegSLen + 1.0, 0, 0, 0.5);
    this.worldCollision.addBox(KEEP_HALF_X, eastSegNMidZ, 0.85, eastSegNLen * 0.5, 'keep_wall', 0, 'east_wall_n');
    this.worldCollision.addBox(KEEP_HALF_X, eastSegSMidZ, 0.85, eastSegSLen * 0.5, 'keep_wall', 0, 'east_wall_s');

    // Twin East Gatehouse Turrets & Sculpted Arched Trade Gateway
    const eastArchGateway = createArchedGateway({
      openingWidth: EAST_ARCH_HALF_W * 2,
      openingHeight: 4.5,
      depth: 1.85,
      stoneMat,
      darkStoneMat,
      woodMat,
      darkWoodMat,
      ironMat,
      archStyle: 'pointed',
      hasSidePilasters: false,
      hasPortcullis: true,
      hasOpenGateDoors: true,
      hasParapetCrest: true,
      bannerColor: '#7c242b'
    });
    eastArchGateway.position.set(KEEP_HALF_X, 0, 0);
    eastArchGateway.rotation.y = Math.PI * 0.5;
    this.scene.add(eastArchGateway);
    for (const tzSide of [-1, 1]) {
      const tz = tzSide * (EAST_ARCH_HALF_W + 0.95);
      const turret = createCastleTower({
        radius: 1.48,
        height: 6.2,
        roofHeight: 2.85,
        stoneMat,
        darkStoneMat,
        roofMat: roofSlateMat,
        windowGlowMat,
        metalMat: ironMat,
        goldMat,
        bannerColor: '#7c242b',
        bannerAngle: Math.PI * 0.5,
        windowAngle: Math.PI * 0.5,
        hasSpire: true,
        hasBanner: true,
        hasPennant: true,
        radialSegments: 12,
        windowCount: 2,
        pilasterCount: 4
      });
      turret.position.set(KEEP_HALF_X, 0, tz);
      this.scene.add(turret);
      this.addRadialAoDisc(KEEP_HALF_X, tz, 2.3, 2.3, 0, 0.52);
      this.worldCollision.addCircle(KEEP_HALF_X, tz, 1.45, 'keep_wall', `east_gate_turret_${tzSide > 0 ? 's' : 'n'}`);
    }

    for (const side of [-1, 1]) {
      const wx = side * KEEP_HALF_X;
      for (const tz of [-9.5, 0.0, 9.5]) {
        if (side === 1 && tz === 0.0) continue;
        const sCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(wx - side * 0.74, 2.35, tz),
          new THREE.Vector3(wx - side * 0.94, 2.45, tz),
          new THREE.Vector3(wx - side * 1.08, 2.58, tz)
        ]);
        const brk = new THREE.Mesh(new THREE.TubeGeometry(sCurve, 12, 0.026, 8, false), ironMat);
        const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 10), darkWoodMat);
        hdl.position.set(wx - side * 1.08, 2.6, tz);
        const flm = this.createLayeredFlame(0.95);
        flm.position.set(wx - side * 1.08, 2.78, tz);
        this.torchFlames.push(flm);
        this.scene.add(brk, hdl, flm);
        this.addGlowHalo(new THREE.Vector3(wx - side * 1.08, 2.95, tz), '#ff9b3d', 1.35, wzPhase(tz));
      }
      const sLight = new THREE.PointLight('#ff9b3d', 1.9, 13.0);
      sLight.position.set(wx - side * 1.7, 2.8, -1.0);
      this.sideTorchLights.push(sLight);
      this.scene.add(sLight);
    }

    const makeTower = (x: number, z: number, tag: string) => {
      const winAng = z < 0 ? 0 : Math.PI;
      const tower = createCastleTower({
        radius: 2.02,
        height: 6.65,
        roofHeight: 3.7,
        stoneMat,
        darkStoneMat,
        roofMat: roofSlateMat,
        windowGlowMat,
        metalMat: ironMat,
        goldMat,
        bannerColor: '#7c242b',
        bannerAngle: winAng,
        windowAngle: winAng,
        hasSpire: true,
        hasBanner: true,
        hasPennant: true,
        radialSegments: 14,
        windowCount: 2,
        pilasterCount: 4
      });
      tower.position.set(x, 0, z);
      this.scene.add(tower);
      const slitZ = z < 0 ? z + 2.05 : z - 2.05;
      this.addRadialAoDisc(x, z, 3.05, 3.05, 0, 0.54);
      this.addGlowHalo(new THREE.Vector3(x, 4.4, slitZ), '#ffaa42', 1.45, x * 0.3);
      this.worldCollision.addCircle(x, z, 2.2, 'watchtower', tag);
    };
    makeTower(-KEEP_HALF_X, NORTH_WALL_Z, 'tower_nw');
    makeTower(KEEP_HALF_X, NORTH_WALL_Z, 'tower_ne');
    makeTower(-KEEP_HALF_X, SOUTH_WALL_Z, 'tower_sw');
    makeTower(KEEP_HALF_X, SOUTH_WALL_Z, 'tower_se');

    // Grand Twin-Bastion Gothic North Gatehouse (passable archway |x| <= 3.2)
    for (const side of [-1, 1] as const) {
      const bx = side * (GATE_ARCH_HALF_W + 1.25);
      const bastion = createCastleTower({
        radius: 1.62,
        height: 6.1,
        roofHeight: 2.9,
        stoneMat,
        darkStoneMat,
        roofMat: roofSlateMat,
        windowGlowMat,
        metalMat: ironMat,
        goldMat,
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
      bastion.position.set(bx, 0, NORTH_WALL_Z + 0.15);
      this.scene.add(bastion);
      this.addRadialAoDisc(bx, NORTH_WALL_Z + 0.15, 2.45, 2.45, 0, 0.54);
      this.worldCollision.addCircle(bx, NORTH_WALL_Z + 0.15, 1.65, 'gatehouse_pier', `north_gate_pier_${side < 0 ? 'w' : 'e'}`);
    }
    const northGateway = createArchedGateway({
      openingWidth: GATE_ARCH_HALF_W * 2,
      openingHeight: 4.85,
      depth: 2.35,
      stoneMat,
      darkStoneMat,
      woodMat,
      darkWoodMat,
      ironMat,
      archStyle: 'pointed',
      hasSidePilasters: false,
      hasPortcullis: true,
      hasOpenGateDoors: true,
      hasParapetCrest: true,
      bannerColor: '#7c242b'
    });
    northGateway.position.set(0, 0, NORTH_WALL_Z + 0.15);
    this.scene.add(northGateway);

    // Twin flickering Gatehouse braziers framing the wide North avenue
    this.addStoneBrazier(-3.3, NORTH_WALL_Z + 2.5, stoneMat, ironMat, flameMat);
    this.worldCollision.addCircle(-3.3, NORTH_WALL_Z + 2.5, 0.45, 'brazier');
    this.addStoneBrazier(3.3, NORTH_WALL_Z + 2.5, stoneMat, ironMat, flameMat);
    this.worldCollision.addCircle(3.3, NORTH_WALL_Z + 2.5, 0.45, 'brazier');

    // Courtyard wrought-iron lanterns lining the wide avenues (all collider-registered)
    for (const [lx, lz] of [
      [-3.1, -4.6],
      [3.1, -4.6],
      [-3.1, 4.6],
      [3.1, 4.6],
      [-9.0, 2.5],
      [9.0, -2.5],
      [-3.1, -11.0],
      [3.1, 10.6]
    ] as Array<[number, number]>) {
      this.addLanternPost(lx, lz, woodMat, ironMat, windowGlowMat);
      this.worldCollision.addCircle(lx, lz, 0.28, 'lantern_post');
    }

    // 3. Half-Timbered Oakhaven Bank & Guildhall (East Courtyard Edge)
    const ghX = -18.0;
    const ghZ = -12.0;
    const guildGroup = new THREE.Group();
    guildGroup.position.set(ghX, getTerrainHeight(ghX, ghZ), ghZ);
    this.addFoundationAoSkirt(ghX + 0.35, ghZ + 0.15, 6.2, 4.9, getTerrainHeight(ghX, ghZ), 0, 0.52);

    const guildBuilding = createTimberFramedBuilding({
      width: 4.3,
      depth: 3.1,
      height: 3.2,
      stories: 2,
      roofStyle: 'gable',
      roofHeight: 2.05,
      doorSide: 'front',
      hasChimney: true,
      chimneySide: -1,
      hasWindows: true,
      hasJetty: true,
      wallStyle: 'timber_plaster',
      stoneMat,
      darkStoneMat,
      plasterMat,
      timberMat: woodMat,
      darkTimberMat: darkWoodMat,
      roofMat: roofSlateMat,
      ironMat,
      windowGlowMat
    });
    guildGroup.add(guildBuilding);
    this.addGlowHalo(new THREE.Vector3(ghX, getTerrainHeight(ghX, ghZ) + 2.1, ghZ + 1.6), '#ffaa42', 2.1, 1.2);

    const awningRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 2.3), roofSlateMat));
    awningRoof.position.set(2.95, 2.35, 1.05);
    awningRoof.rotation.z = -0.22;
    const awnPost1 = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), darkWoodMat));
    awnPost1.position.set(3.82, 1.05, 0.15);
    const awnPost2 = awnPost1.clone();
    awnPost2.position.set(3.82, 1.05, 1.95);
    // Bank Teller stone & brass booth + vault strongboxes under the awning
    const tellerCounter = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.92, 0.65), stoneMat));
    tellerCounter.position.set(2.9, 0.46, 1.05);
    const tellerBrass = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.69), goldMat));
    tellerBrass.position.set(2.9, 0.95, 1.05);
    const vaultBox = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.52), ironMat));
    vaultBox.position.set(-1.3, 0.28, 1.85);
    const vaultTrim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.56), goldMat);
    vaultTrim.position.set(-1.3, 0.58, 1.85);
    // Gold coin emblem mounted above the bank teller booth (world-space bank signage)
    const bankY = getTerrainHeight(ghX, ghZ);
    const coinEmblem = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 16), goldMat));
    coinEmblem.position.set(ghX + 2.9, bankY + 1.9, ghZ + 1.05);
    guildGroup.add(awningRoof, awnPost1, awnPost2, tellerCounter, tellerBrass, vaultBox, vaultTrim, coinEmblem);
    this.scene.add(guildGroup);
    this.worldCollision.addBox(ghX, ghZ, 2.35, 1.65, 'building', 0, 'guildhall_bank');
    this.worldCollision.addBox(ghX + 2.9, ghZ + 1.05, 0.95, 0.48, 'bank_counter', 0, 'bank_teller');
    this.registerInteractive(tellerCounter, { type: 'bank', id: 'oakhaven_bank', name: 'Bank Booth' });
    this.addContactShadow(() => ghX + 2.9, () => ghZ + 1.05, 0.6);

    // Warm lantern light above the Oakhaven bank booth (diegetic signage, not a shader change)
    const bankLight = new THREE.PointLight('#fde047', 3.4, 13);
    bankLight.position.set(ghX + 2.9, bankY + 2.55, ghZ + 1.05);
    this.scene.add(bankLight);
    this.addGlowHalo(new THREE.Vector3(ghX + 2.9, bankY + 2.55, ghZ + 1.05), '#fde047', 1.7, 4.2);

    // Weathered stone plaque — Sealed Reliquary rumor (Oakhaven Keep, east courtyard edge)
    const plaqueY = getTerrainHeight(20.0, 0.0);
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(20.0, plaqueY, 0.0);
    const plaquePost = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.14), stoneMat));
    plaquePost.position.y = 0.3;
    const plaqueFace = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.08), stoneMat));
    plaqueFace.position.set(0.62, 0.75, 0);
    plaqueGroup.add(plaquePost, plaqueFace);
    this.scene.add(plaqueGroup);
    this.worldCollision.addBox(20.0, 0.0, 0.9, 0.9, 'prop', 0, 'oakhaven_plaque');
    this.registerInteractive(plaqueGroup, { type: 'inspect', id: 'oakhaven_plaque', name: 'Weathered Stone Plaque' });

    // Artisan Crafting Workbench (`craft_arrow_shafts`) — NW Market Square
    const wbX = -8.8;
    const wbZ = -5.8;
    const benchGroup = new THREE.Group();
    benchGroup.position.set(wbX, getTerrainHeight(wbX, wbZ), wbZ);
    const benchTop = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 0.85), woodMat));
    benchTop.position.y = 0.78;
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.32, 0.32]) {
        const leg = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.12), darkWoodMat));
        leg.position.set(lx, 0.36, lz);
        benchGroup.add(leg);
      }
    }
    const makeHitBox = (w: number, h: number, d: number, yCenter = h * 0.5): THREE.Mesh => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      box.position.y = yCenter;
      box.userData.isHitVolume = true;
      box.castShadow = false;
      box.receiveShadow = false;
      return box;
    };

    const benchLogs = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 6), barkMat);
    benchLogs.rotation.z = Math.PI / 2;
    benchLogs.position.set(-0.32, 0.94, 0.05);
    const benchTool = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.1), steelMat);
    benchTool.position.set(0.35, 0.89, -0.05);
    benchTool.rotation.y = 0.4;
    benchGroup.add(benchTop, benchLogs, benchTool, makeHitBox(1.85, 1.2, 1.15, 0.6));
    this.scene.add(benchGroup);
    this.worldCollision.addBox(wbX, wbZ, 0.92, 0.55, 'workbench', 0, 'craft_arrow_shafts');
    this.registerInteractive(benchGroup, {
      type: 'crafting',
      id: 'craft_arrow_shafts',
      name: 'Artisan Workbench'
    });

    // 4. Courtyard Hearth & Campfire (`cook_shrimp`) — beside Central Fountain Plaza
    const hearthX = -4.6;
    const hearthZ = 2.6;
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(hearthX, getTerrainHeight(hearthX, hearthZ), hearthZ);
    this.worldCollision.addCircle(hearthX, hearthZ, 1.28, 'hearth', 'cook_shrimp');
    const hearthRing = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, 0.42, 12), stoneMat));
    hearthRing.position.y = 0.18;
    const ashBed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: '#241914', roughness: 0.96 })
    );
    ashBed.position.y = 0.38;

    const charLogMat = new THREE.MeshStandardMaterial({ color: '#2d1c12', roughness: 0.92 });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.95, 6), charLogMat);
      log.rotation.z = Math.PI / 2 - 0.18;
      log.rotation.y = (i * Math.PI) / 3 + 0.25;
      log.position.y = 0.46;
      hearthGroup.add(log);
    }

    // 3 offset layered flickering flame tongues in crimson-orange, warm orange-amber & gold
    const tongueSpecs: [number, number, number, number, string, number][] = [
      [0, 0.62, 0, 0.28, '#dc2626', 0.72],
      [-0.14, 0.58, 0.1, 0.22, '#f97316', 0.62],
      [0.14, 0.56, -0.08, 0.18, '#facc15', 0.52]
    ];
    for (const [fx, fy, fz, rad, col, h] of tongueSpecs) {
      const tongue = new THREE.Mesh(
        new THREE.OctahedronGeometry(rad, 0),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: col === '#facc15' ? 0.94 : 0.84 })
      );
      tongue.scale.set(0.82, h / rad, 0.82);
      tongue.position.set(fx, fy, fz);
      this.hearthFlames.push(tongue);
      hearthGroup.add(tongue);
    }

    const spitL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 6), ironMat);
    spitL.position.set(-0.68, 0.82, 0);
    spitL.rotation.z = -0.14;
    const spitR = spitL.clone();
    spitR.position.x = 0.68;
    spitR.rotation.z = 0.14;
    const spitBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), ironMat);
    spitBar.rotation.z = Math.PI / 2;
    spitBar.position.y = 1.48;
    const pot = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.36, 8), ironMat));
    pot.position.y = 1.18;
    hearthGroup.add(hearthRing, ashBed, spitL, spitR, spitBar, pot);
    this.scene.add(hearthGroup);
    this.addGlowHalo(new THREE.Vector3(0, 0.95, 0), '#ff9b3d', 2.1, 0.2);
    this.registerInteractive(hearthGroup, {
      type: 'cooking',
      id: 'cook_shrimp',
      name: 'Courtyard Hearth'
    });

    // 5. Whisperwood Grove & Courtyard Sculpted Trees (built via fantasyAssets.createSculptedTree)

    const createTaperedTubeGeo = (
      curve: THREE.CatmullRomCurve3,
      tubularSegs: number,
      rStart: number,
      rEnd: number,
      radialSegs: number
    ): THREE.TubeGeometry => {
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
    };

    // Reusable bowed dome leaf card with outward-bent smooth normals
    const bowedCardGeo = new THREE.PlaneGeometry(1, 1, 4, 4);
    const bcPos = bowedCardGeo.attributes.position as THREE.BufferAttribute;
    const bcNorm = bowedCardGeo.attributes.normal as THREE.BufferAttribute;
    const tmpN = new THREE.Vector3();
    for (let i = 0; i < bcPos.count; i++) {
      const u = bcPos.getX(i);
      const v = bcPos.getY(i);
      const dome = -(u * u + v * v) * 0.42;
      bcPos.setZ(i, dome);
      tmpN.set(u * 0.9, v * 0.9, 1.0).normalize();
      bcNorm.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
    }

    const addTreeHitCyl = (group: THREE.Group, radius: number, height: number): void => {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      cyl.position.y = height * 0.5;
      cyl.userData.isHitVolume = true;
      cyl.castShadow = false;
      cyl.receiveShadow = false;
      group.add(cyl);
      const colRadius = Math.max(0.42, Math.min(0.85, radius * 0.62));
      this.worldCollision.addCircle(group.position.x, group.position.z, colRadius, 'tree');
    };

    const makeAlphaConifer = (
      x: number,
      z: number,
      scale: number,
      mat: THREE.Material,
      nodeId: string | null,
      name: string,
      tierCount = 5
    ) => {
      if (isOnPathOrPlaza(x, z)) return;
      const isMaple = mat === mapleLeafMat;
      const isYew = mat === yewMat;
      const treeGroup = createSculptedTree({
        kind: isMaple ? 'maple' : isYew ? 'yew' : 'pine',
        scale,
        seed: x * 0.73 + z * 0.41,
        barkMat,
        foliageMat: isMaple ? mapleClusterMat : isYew ? yewClusterMat : pineClusterMat,
        tierCount,
        withRoots: nodeId !== null
      });
      const ty = getTerrainHeight(x, z);
      treeGroup.position.set(x, ty, z);
      this.treeAnchorPositions.push([x, z, scale]);
      this.addRadialAoDisc(x, z, Math.max(0.95, 1.35 * scale), Math.max(0.95, 1.35 * scale), ty, 0.48);
      if (!nodeId) {
        this.worldCollision.addCircle(x, z, Math.max(0.42, 0.36 * scale), 'tree');
      }
      if (nodeId) {
        addTreeHitCyl(treeGroup, 0.85 * scale, 3.4 * scale);
        this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
      }
      this.scene.add(treeGroup);
    };

    const makeOak = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      if (isOnPathOrPlaza(x, z)) return;
      const treeGroup = createSculptedTree({
        kind: 'oak',
        scale,
        seed: x - z,
        barkMat,
        foliageMat: oakClusterMat
      });
      const ty = getTerrainHeight(x, z);
      treeGroup.position.set(x, ty, z);
      this.treeAnchorPositions.push([x, z, scale]);
      this.addRadialAoDisc(x, z, Math.max(1.1, 1.65 * scale), Math.max(1.1, 1.65 * scale), ty, 0.5);
      addTreeHitCyl(treeGroup, 0.95 * scale, 3.2 * scale);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    const makeWillow = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      if (isOnPathOrPlaza(x, z)) return;
      const treeGroup = createSculptedTree({
        kind: 'willow',
        scale,
        seed: z * 0.91 + x * 0.27,
        barkMat,
        foliageMat: willowMat,
        crownFoliageMat: willowClusterMat
      });
      const ty = getTerrainHeight(x, z);
      treeGroup.position.set(x, ty, z);
      this.treeAnchorPositions.push([x, z, scale]);
      this.addRadialAoDisc(x, z, Math.max(1.1, 1.55 * scale), Math.max(1.1, 1.55 * scale), ty, 0.48);
      addTreeHitCyl(treeGroup, 0.95 * scale, 3.0 * scale);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    // Woodcutting nodes relocated strictly outside Oakhaven Keep walls (zero trees inside courtyard or training yard)
    makeAlphaConifer(-28.0, 14.5, 1.05, pineMat, 'normal_tree', 'Oakhaven Pine', 5);
    makeOak(34.5, -19.5, 1.05, 'oak_tree', 'Oak Tree');
    makeWillow(29.5, 16.5, 1.0, 'willow_tree', 'Willow Tree');
    makeAlphaConifer(36.5, -17.0, 1.15, yewMat, 'yew_tree', 'Ancient Yew', 5);

    // Scenic outer flank conifers well outside the enlarged keep walls
    const ridgePines: [number, number, number][] = [
      [-24.6, -12.0, 1.35],
      [-25.2, 2.0, 1.4],
      [-24.8, 12.5, 1.3],
      [24.6, -11.5, 1.35],
      [25.2, 2.5, 1.45],
      [24.8, 12.0, 1.3]
    ];
    for (const [rx, rz, rs] of ridgePines) {
      makeAlphaConifer(rx, rz, rs, yewMat, null, 'Ridge Pine', 4);
    }

    // Northeast District: Fenced Training Yard with 3 Combat Training Dummies & Archery Targets
    const tyPosts: Array<[number, number]> = [
      [8.0, -13.2], [11.2, -13.2], [14.4, -13.2], [17.6, -13.2], [19.4, -13.2],
      [19.4, -10.0], [19.4, -6.8], [19.4, -3.6],
      [8.0, -10.0], [8.0, -6.8]
    ];
    for (const [px, pz] of tyPosts) {
      const fPost = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.25, 8), darkWoodMat));
      fPost.position.set(px, 0.62, pz);
      this.scene.add(fPost);
      this.worldCollision.addCircle(px, pz, 0.18, 'fence_post');
    }
    const tyRails: Array<[number, number, number, number]> = [
      [13.7, -13.2, 5.8, 0.1],
      [19.4, -8.4, 0.1, 4.9],
      [8.0, -10.0, 0.1, 3.3]
    ];
    for (const [rx, rz, hw, hd] of tyRails) {
      const rail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.1, hd * 2), woodMat));
      rail.position.set(rx, 0.85, rz);
      this.scene.add(rail);
      this.worldCollision.addBox(rx, rz, hw, hd, 'fence');
    }

    // 3 Sculpted Wood-and-Straw Combat Training Dummies
    for (const [dx, dz] of [
      [10.2, -10.6],
      [13.2, -10.6],
      [16.2, -10.6]
    ] as Array<[number, number]>) {
      const dummy = new THREE.Group();
      dummy.position.set(dx, 0, dz);
      const dBase = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 10), darkWoodMat));
      dBase.position.y = 0.07;
      const dPost = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.7, 8), darkWoodMat));
      dPost.position.y = 0.92;
      const dTorso = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.68, 10), plasterMat));
      dTorso.position.y = 1.18;
      const dArms = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.11, 0.11), darkWoodMat));
      dArms.position.y = 1.38;
      const dHead = castShadowMesh(new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), plasterMat));
      dHead.position.y = 1.78;
      dummy.add(dBase, dPost, dTorso, dArms, dHead);
      this.scene.add(dummy);
      this.worldCollision.addCircle(dx, dz, 0.56, 'training_dummy');
    }
    // 2 Archery Targets on east side of Training Yard
    for (const tz of [-8.8, -5.8]) {
      const target = new THREE.Group();
      target.position.set(18.1, 0, tz);
      target.rotation.y = -Math.PI / 2;
      const legL = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6), darkWoodMat));
      legL.position.set(-0.32, 0.68, -0.15);
      legL.rotation.z = -0.18;
      const legR = legL.clone();
      legR.position.x = 0.32;
      legR.rotation.z = 0.18;
      const bullOuter = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 16), plasterMat));
      bullOuter.rotation.x = Math.PI / 2;
      bullOuter.position.set(0, 1.18, 0);
      const bullRed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.18, 16),
        new THREE.MeshStandardMaterial({ color: '#b83232', roughness: 0.7 })
      );
      bullRed.rotation.x = Math.PI / 2;
      bullRed.position.set(0, 1.18, 0);
      const bullGold = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), goldMat);
      bullGold.rotation.x = Math.PI / 2;
      bullGold.position.set(0, 1.18, 0);
      target.add(legL, legR, bullOuter, bullRed, bullGold);
      this.scene.add(target);
      this.worldCollision.addCircle(18.1, tz, 0.62, 'archery_target');
    }

    // 6. Quarry Mining Outcrops (sculpted noise-displaced boulders + crystalline ore veins)
    const makeOreRock = (x: number, z: number, type: OreVeinType, name: string) => {
      if (isOnPathOrPlaza(x, z)) return;
      const def = getOreVeinDef(type);
      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, getTerrainHeight(x, z), z);
      this.boulderAnchorPositions.push([x, z, 1.15]);
      const baseRock = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(0.95, 2, x * 1.3 + z), stoneMat));
      baseRock.position.y = 0.54;
      baseRock.scale.set(1.22, 0.85, 1.08);
      const oreMat = createOreVeinMaterial(type);
      applyTwilightShader(oreMat, { rimStrength: 0.32, shadowStrength: 0.16, celSpecular: 0.1 });
      const v1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), oreMat);
      v1.position.set(0.26, 0.86, 0.24);
      const v2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), oreMat);
      v2.position.set(-0.28, 0.72, -0.22);
      const v3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), oreMat);
      v3.position.set(0.05, 1.02, -0.18);
      rockGroup.add(baseRock, v1, v2, v3);
      rockGroup.scale.setScalar(1.06);
      this.scene.add(rockGroup);
      this.worldCollision.addCircle(x, z, 1.18, 'ore_rock', def.nodeId);
      this.registerInteractive(rockGroup, { type: 'gathering', id: def.nodeId, name });
    };
    // Generously spaced starter Mining Outcrop along east side of Smithy Plaza (SE district)
    makeOreRock(16.2, 4.4, 'copper', 'Copper Vein');
    makeOreRock(18.2, 6.8, 'tin', 'Tin Vein');
    // Oakhaven Keep is a starter area: no Iron or Coal veins here. The
    // ecosystem populator places the starter Copper/Tin pair at the deeper
    // alcove positions; all Iron/Coal lives in the Ironcrag Ridge rocky
    // quarry strictly outside Dawnport.

    // 7. Blacksmith Forge Pavilion (`smelt_bronze_bar`) + Torin's Armory Rack (`torins_armory`)
    const smithX = 11.6;
    const smithZ = 6.2;
    const smithGroup = new THREE.Group();
    smithGroup.position.set(smithX, getTerrainHeight(smithX, smithZ), smithZ);
    this.addFoundationAoSkirt(smithX - 0.15, smithZ + 0.1, 5.2, 4.4, getTerrainHeight(smithX, smithZ), 0, 0.5);
    this.worldCollision.addBox(smithX, smithZ, 2.25, 1.75, 'smithy_pavilion', 0, 'smelt_bronze_bar');

    const forge = createBlacksmithForge({
      width: 1.55,
      depth: 1.4,
      height: 2.1,
      facing: '-x',
      stoneMat,
      darkStoneMat,
      woodMat,
      darkWoodMat,
      ironMat,
      flameMat,
      hasBellows: true,
      bellowsSide: -1
    });
    forge.position.set(0.35, 0, -0.05);
    this.addGlowHalo(new THREE.Vector3(smithX - 0.55, getTerrainHeight(smithX, smithZ) + 0.9, smithZ), '#ff6e24', 2.2, 1.9);

    for (const [px, pz, ph] of [
      [-1.7, -1.0, 2.95],
      [-1.7, 1.05, 3.05],
      [0.98, -1.0, 2.45],
      [0.98, 1.05, 2.55]
    ]) {
      const post = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, ph, 0.14), darkWoodMat));
      post.position.set(px, ph / 2 - 0.1, pz);
      smithGroup.add(post);
    }
    const smithRoof = castShadowMesh(
      new THREE.Mesh(this.createConcaveGableRoofGeo(2.8, 1.05, 3.2), roofSlateMat)
    );
    smithRoof.rotation.y = Math.PI / 2;
    smithRoof.position.set(-0.36, 2.7, 0.02);
    const smithRidge = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.14, 0.14), darkWoodMat);
    smithRidge.position.set(-0.36, 3.68, 0.02);
    smithGroup.add(smithRidge);

    const stump = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.54, 8), barkMat));
    stump.position.set(-1.32, 0.24, 0.58);
    const anvil = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.4, 0.38), ironMat));
    anvil.position.set(-1.32, 0.64, 0.58);
    const trough = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.46, 1.08), woodMat));
    trough.position.set(-0.08, 0.2, 1.32);

    smithGroup.add(forge, smithRoof, stump, anvil, trough);
    this.scene.add(smithGroup);
    this.registerInteractive(smithGroup, {
      type: 'smithing',
      id: 'smelt_bronze_bar',
      name: 'Oakhaven Forge'
    });

    // Torin's Armory Weapon Rack (`torins_armory`) — SE Smithy Plaza
    const rackX = 14.0;
    const rackZ = 3.8;
    const rackGroup = new THREE.Group();
    rackGroup.position.set(rackX, getTerrainHeight(rackX, rackZ), rackZ);
    const rFrameL = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 0.12), darkWoodMat));
    rFrameL.position.set(-0.65, 0.72, 0);
    const rFrameR = rFrameL.clone();
    rFrameR.position.x = 0.65;
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.12), woodMat);
    rBar.position.y = 1.2;
    const rBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.55), woodMat);
    rBase.position.y = 0.08;
    for (const sx of [-0.35, 0, 0.35]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.04), steelMat);
      blade.position.set(sx, 0.75, 0.12);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), goldMat);
      guard.position.set(sx, 1.05, 0.12);
      rackGroup.add(blade, guard);
    }
    rackGroup.add(rFrameL, rFrameR, rBar, rBase, makeHitBox(1.8, 1.65, 0.9, 0.82));
    this.scene.add(rackGroup);
    this.worldCollision.addBox(rackX, rackZ, 0.82, 0.38, 'weapon_rack', 0, 'torins_armory');
    this.registerInteractive(rackGroup, {
      type: 'shop',
      id: 'torins_armory',
      name: "Torin's Armory"
    });

    const addCrate = (x: number, z: number, s = 1, rot = 0.2) => {
      const crate = createIronBandedCrate({ woodMat, ironMat, scale: s });
      crate.position.set(x, getTerrainHeight(x, z) - 0.02, z);
      crate.rotation.y = rot;
      this.scene.add(crate);
      this.addContactShadow(() => x, () => z, 0.4 * s);
      this.worldCollision.addCircle(x, z, 0.44 * s, 'crate');
    };
    const addBarrel = (x: number, z: number) => {
      const barrel = createIronBandedBarrel({ woodMat, ironMat, scale: 1.0 });
      barrel.position.set(x, getTerrainHeight(x, z) - 0.02, z);
      this.scene.add(barrel);
      this.addContactShadow(() => x, () => z, 0.32);
      this.worldCollision.addCircle(x, z, 0.32, 'barrel');
    };
    // Coal bins, crates & barrels around SE Smithy Plaza
    addCrate(9.0, 4.8, 1.0, 0.25);
    addCrate(9.5, 5.5, 0.78, -0.35);
    addBarrel(9.2, 7.6);
    addBarrel(13.8, 9.2);

    // Helper for visible 3D wooden side-railings & posts along boardwalk edges
    const addRailSegment = (
      group: THREE.Group,
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      deckY: number,
      tag = 'dock_rail'
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const rotY = Math.atan2(dx, dz);

      const postCount = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < postCount; i++) {
        const t = i / (postCount - 1);
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const post = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.14), darkWoodMat));
        post.position.set(px, deckY + 0.48, pz);
        group.add(post);
      }
      // Upper and lower horizontal rail beams
      for (const ry of [deckY + 0.86, deckY + 0.48]) {
        const beam = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, len), woodMat));
        beam.position.set(cx, ry, cz);
        beam.rotation.y = rotY;
        group.add(beam);
      }
      // Register solid box collider matching rail segment
      this.worldCollision.addBox(cx, cz, 0.14, len * 0.5, tag, rotY);
    };

    // 8. SW Courtyard Mill Pond (-13.2, 7.6) with Normal-Mapped Ripples & Railed Pier
    this.waterMesh = createWaterMesh({
      width: 9.2,
      depth: 7.0,
      segments: 36,
      deepColor: '#0e4163',
      shallowColor: '#22d3ee',
      foamColor: '#dff8fa',
      sunColor: '#ffd18c',
      twilightColor: '#583f82',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR,
      normalMap: this.textures.getWaterNormal(1, 1)
    });
    this.waterMesh.position.set(POND_CENTER_X, POND_WATER_Y, POND_CENTER_Z);
    this.scene.add(this.waterMesh);

    const reedMat = new THREE.MeshStandardMaterial({ color: '#3e5230', roughness: 0.9 });
    const cattailMat = new THREE.MeshStandardMaterial({ color: '#523722', roughness: 0.86 });
    applyTwilightShader(reedMat, { rimStrength: 0.24, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(cattailMat, { rimStrength: 0.24, shadowStrength: 0.18, celSpecular: 0.04 });
    for (const [bx, bz, bs] of [
      [-17.2, 7.2, 0.48],
      [-15.8, 10.2, 0.42],
      [-10.4, 10.0, 0.4],
      [-10.0, 5.2, 0.38],
      [-15.6, 4.8, 0.44],
      [-17.0, 5.9, 0.36]
    ] as [number, number, number][]) {
      const boulder = castShadowMesh(
        new THREE.Mesh(this.createSculptedRockGeo(bs, 2, bx * 2.1 + bz), stoneMat)
      );
      boulder.scale.set(1.25, 0.72, 1.0);
      boulder.position.set(bx, getTerrainHeight(bx, bz) + bs * 0.25, bz);
      this.scene.add(boulder);
      this.boulderAnchorPositions.push([bx, bz, bs * 1.1]);
      this.worldCollision.addCircle(bx, bz, bs * 1.15, 'boulder');
    }
    for (const [rx, rz] of [
      [-16.4, 5.5],
      [-16.6, 9.2],
      [-11.2, 10.4],
      [-10.5, 5.0]
    ] as [number, number][]) {
      const ry = getTerrainHeight(rx, rz);
      for (let i = 0; i < 3; i++) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.8 + i * 0.14, 5), reedMat);
        stem.position.set(rx + (i - 1) * 0.18, ry + 0.35, rz + ((i % 2) - 0.5) * 0.16);
        stem.rotation.z = (i - 1) * 0.12;
        this.scene.add(stem);
        if (i === 1) {
          const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), cattailMat);
          tip.position.set(stem.position.x, ry + 0.78, stem.position.z);
          this.scene.add(tip);
        }
      }
    }

    // Railed Wooden Mill Pond Fishing Pier (extending west from shore at x=-9.0 to -12.4)
    const dockGroup = new THREE.Group();
    const deckBaseY = 0.22;
    const pondPierCenterZ = POND_CENTER_Z;
    for (let i = 0; i < 9; i++) {
      const plank = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 1.56), woodMat));
      plank.position.set(-8.8 - i * 0.42, deckBaseY, pondPierCenterZ);
      dockGroup.add(plank);
    }
    for (const bz of [pondPierCenterZ - 0.56, pondPierCenterZ + 0.56]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.14), darkWoodMat);
      beam.position.set(-10.45, deckBaseY - 0.1, bz);
      dockGroup.add(beam);
    }
    for (const [px, pz] of [
      [-12.1, pondPierCenterZ - 0.7],
      [-12.1, pondPierCenterZ + 0.7],
      [-9.8, pondPierCenterZ - 0.7],
      [-9.8, pondPierCenterZ + 0.7]
    ]) {
      const piling = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 7), darkWoodMat));
      piling.position.set(px, 0.25, pz);
      dockGroup.add(piling);
    }
    // Side & tip railings leaving east landward end (-8.6) open
    addRailSegment(dockGroup, -12.2, pondPierCenterZ - 0.74, -8.8, pondPierCenterZ - 0.74, deckBaseY, 'pond_dock_rail');
    addRailSegment(dockGroup, -12.2, pondPierCenterZ + 0.74, -8.8, pondPierCenterZ + 0.74, deckBaseY, 'pond_dock_rail');
    addRailSegment(dockGroup, -12.2, pondPierCenterZ - 0.74, -12.2, pondPierCenterZ + 0.74, deckBaseY, 'pond_dock_rail');
    this.worldCollision.addWalkableDeck({
      id: 'pond_pier',
      minX: -12.2,
      maxX: -8.6,
      minZ: pondPierCenterZ - 0.78,
      maxZ: pondPierCenterZ + 0.78,
      deckY: deckBaseY,
      entryZones: [{ minX: -9.1, maxX: -8.2, minZ: pondPierCenterZ - 0.85, maxZ: pondPierCenterZ + 0.85 }]
    });

    const dockLanternGroup = new THREE.Group();
    const lanternPost = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 8), darkWoodMat));
    lanternPost.position.set(-8.9, 0.9, pondPierCenterZ - 0.85);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8), windowGlowMat);
    lanternGlass.position.set(-8.9, 1.65, pondPierCenterZ - 0.85);
    dockLanternGroup.add(lanternPost, lanternGlass);
    dockGroup.add(dockLanternGroup);
    this.lanternGroups.push(dockLanternGroup);
    this.lanternPositions.push(new THREE.Vector3(-8.9, 1.65, pondPierCenterZ - 0.85));
    this.scene.add(dockGroup);
    this.addGlowHalo(new THREE.Vector3(-8.9, 1.65, pondPierCenterZ - 0.85), '#ffaa42', 1.7, 2.7);

    const makeFishingSpot = (x: number, z: number, nodeId: string, name: string, colorHex = '#a5f3fc') => {
      const spotGroup = new THREE.Group();
      spotGroup.position.set(x, 0.07, z);
      const hitDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.85, 0.28, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      const ringGeo = new THREE.RingGeometry(0.3, 0.44, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      this.rippleRings.push(ring);
      const floatBot = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 7, 7),
        new THREE.MeshStandardMaterial({ color: '#e5d8bd', roughness: 0.6 })
      );
      const floatTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 7, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#c44040', roughness: 0.55 })
      );
      floatTop.position.y = 0.015;
      spotGroup.add(hitDisc, ring, floatBot, floatTop);
      this.scene.add(spotGroup);
      this.registerInteractive(spotGroup, { type: 'gathering', id: nodeId, name });
    };
    makeFishingSpot(-12.6, 6.2, 'shrimp_spot', 'Shrimp Shallows');
    makeFishingSpot(-14.6, 8.8, 'trout_spot', 'Trout Rapids');
    makeFishingSpot(-13.8, 5.9, 'salmon_spot', 'Salmon Weir', '#fdba74');
    makeFishingSpot(-15.2, 7.6, 'lobster_spot', 'Lobster Cove', '#f87171');
    this.registerInteractive(dockGroup, { type: 'gathering', id: 'shrimp_spot', name: 'Shrimp Shallows' });

    // 9. Ancient Magic Shrine (SW Courtyard at (-6.2, 11.2)) + Veylan's Arcane Rune Table
    const shrineX = -6.2;
    const shrineZ = 11.2;
    const shrineGroup = new THREE.Group();
    const shrineY = getTerrainHeight(shrineX, shrineZ);
    shrineGroup.position.set(shrineX, shrineY, shrineZ);
    this.addRadialAoDisc(shrineX, shrineZ, 3.05, 3.05, shrineY, 0.5);
    const shrineBase = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.45, 0.36, 10), stoneMat));
    shrineBase.position.y = 0.16;

    const auraGeo = new THREE.RingGeometry(0.85, 1.18, 28);
    auraGeo.rotateX(-Math.PI / 2);
    this.shrineAuraRing = new THREE.Mesh(
      auraGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.shrineAuraRing.position.y = 0.38;
    shrineGroup.add(shrineBase, this.shrineAuraRing);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const ox = Math.cos(angle) * 1.55;
      const oz = Math.sin(angle) * 1.55;
      const pillar = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.56, 0.34), runeStoneMat));
      pillar.position.set(ox, 0.94, oz);
      const cap = castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.36, 4), darkStoneMat));
      cap.position.set(ox, 1.88, oz);
      cap.rotation.y = Math.PI / 4;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), runeMat);
      band.position.set(ox, 1.18, oz);
      shrineGroup.add(pillar, cap, band);
    }

    this.crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
    this.crystalMesh.position.y = 1.75;
    shrineGroup.add(this.crystalMesh);
    this.scene.add(shrineGroup);
    this.worldCollision.addCircle(shrineX, shrineZ, 1.9, 'shrine', 'ancient_shrine');
    this.addGlowHalo(new THREE.Vector3(shrineX, shrineY + 1.75, shrineZ), '#38bdf8', 2.6, 3.1);

    // Veylan's Arcane Emporium Rune Table (`veylans_emporium`)
    const rtX = -3.6;
    const rtZ = 10.6;
    const rtGroup = new THREE.Group();
    rtGroup.position.set(rtX, getTerrainHeight(rtX, rtZ), rtZ);
    const rtTop = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 0.14, 8), darkStoneMat));
    rtTop.position.y = 0.72;
    const rtBase = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 0.7, 8), stoneMat));
    rtBase.position.y = 0.35;
    const rtOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), crystalMat);
    rtOrb.position.y = 1.08;
    rtGroup.add(rtBase, rtTop, rtOrb, makeHitBox(1.5, 1.45, 1.5, 0.72));
    this.scene.add(rtGroup);
    this.worldCollision.addCircle(rtX, rtZ, 0.72, 'rune_table', 'veylans_emporium');
    this.registerInteractive(rtGroup, {
      type: 'shop',
      id: 'veylans_emporium',
      name: "Veylan's Arcane Emporium"
    });

    // 10. Northwest Market Square Stalls (`oakhaven_general` + Provisions & Potion stalls)
    const stallFabric = this.textures.get('fabric');
    const clothMaps = {
      ...(stallFabric.map ? { map: stallFabric.map } : {}),
      ...(stallFabric.normalMap ? { normalMap: stallFabric.normalMap, normalScale: nScale(0.18) } : {}),
      ...(stallFabric.bumpMap ? { bumpMap: stallFabric.bumpMap, bumpScale: 0.015 } : {}),
      ...(stallFabric.roughnessMap ? { roughnessMap: stallFabric.roughnessMap } : {})
    };
    const clothRed = new THREE.MeshStandardMaterial({ color: '#782a2a', roughness: 0.91, ...clothMaps });
    const clothCream = new THREE.MeshStandardMaterial({ color: '#c7b699', roughness: 0.91, ...clothMaps });
    const clothBlue = new THREE.MeshStandardMaterial({ color: '#2b476b', roughness: 0.91, ...clothMaps });
    const clothGreen = new THREE.MeshStandardMaterial({ color: '#3e5230', roughness: 0.91, ...clothMaps });
    applyTwilightShader(clothRed, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(clothCream, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(clothBlue, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(clothGreen, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });

    const buildMarketStall = (
      x: number,
      z: number,
      rotY: number,
      stripeMat: THREE.Material,
      displayKind: MarketStallDisplayKind,
      colId?: string
    ): THREE.Group => {
      const sy = getTerrainHeight(x, z);
      const sg = createMarketStall({
        width: 2.35,
        depth: 1.25,
        height: 2.15,
        canopyMat: stripeMat,
        stripeMat: clothCream,
        woodMat,
        darkWoodMat,
        ironMat,
        glowMat: windowGlowMat,
        hasDisplayCrates: true,
        hasSideDrape: true,
        hasLanternHook: true,
        displayKind
      });
      sg.position.set(x, sy, z);
      sg.rotation.y = rotY;
      this.addFoundationAoSkirt(x, z, 3.2, 1.9, sy, rotY, 0.46);
      sg.add(makeHitBox(2.6, 2.3, 1.6, 1.15));
      this.scene.add(sg);
      this.addContactShadow(() => x, () => z, 1.1);
      this.worldCollision.addBox(x, z, 1.25, 0.65, 'market_stall', rotY, colId);
      return sg;
    };

    const stallGroup = buildMarketStall(-12.0, -8.0, 0.0, clothRed, 'general', 'oakhaven_general');
    addCrate(-9.6, -10.9, 0.85, 0.35);
    addBarrel(-9.6, -10.1);
    this.registerInteractive(stallGroup, {
      type: 'shop',
      id: 'oakhaven_general',
      name: 'Oakhaven General Supply'
    });
    // Additional decorative market stalls framing NW square (Provisions & Apothecary)
    buildMarketStall(-16.0, -8.0, Math.PI * 0.5, clothGreen, 'provisions', 'market_bakery');
    buildMarketStall(-8.0, -8.0, -0.25, clothBlue, 'apothecary', 'market_potions');

    // 11. All 6 Articulated NPCs with Quest Markers (spaced cleanly in their home districts)
    const npcSpecs: Array<{
      id: string;
      name: string;
      x: number;
      z: number;
      robe: string;
      trim: string;
      questId?: string;
    }> = [
      { id: 'elara', name: 'Elara', x: -3.8, z: 4.1, robe: '#9f4f2f', trim: '#e7c9a9', questId: 'hearth_of_oakhaven' },
      { id: 'torin', name: 'Torin', x: 10.2, z: 4.0, robe: '#475569', trim: '#e0b96e', questId: 'blades_for_the_watch' },
      { id: 'aldric', name: 'Captain Aldric', x: 4.2, z: -12.8, robe: '#1d4ed8', trim: '#eab308', questId: 'shadows_whisperwood' },
      { id: 'veylan', name: 'Veylan', x: -4.2, z: 9.2, robe: '#155e75', trim: '#67e8f9' },
      { id: 'mirabel', name: 'Lorekeeper Mirabel', x: -12.2, z: -6.8, robe: '#5b21b6', trim: '#ddd6fe', questId: 'sunken_shrine' },
      { id: 'garrick', name: 'Garrick', x: -11.4, z: -9.3, robe: '#7c2d12', trim: '#fbbf24', questId: 'kings_road_contraband' }
    ];

    for (const spec of npcSpecs) {
      const rig = createSculptedNpc(spec, this.textures);
      rig.root.position.set(spec.x, getTerrainHeight(spec.x, spec.z), spec.z);
      this.scene.add(rig.root);
      this.addContactShadow(() => rig.root.position.x, () => rig.root.position.z, 0.5);
      this.npcRigs.push(rig);
      this.registerInteractive(rig.root, { type: 'npc', id: spec.id, name: spec.name });

      if (spec.questId) {
        const markerMat = new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 1.25,
          roughness: 0.25,
          metalness: 0.3
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), markerMat);
        marker.position.set(0, 2.28, 0);
        rig.root.add(marker);
        this.questMarkers.push({ questId: spec.questId, marker, mat: markerMat, baseY: 2.28 });
      } else if (spec.id === 'veylan') {
        const markerMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 1.2,
          roughness: 0.25
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), markerMat);
        marker.position.set(0, 2.28, 0);
        marker.visible = false;
        rig.root.add(marker);
        this.questMarkers.push({
          questId: 'shadows_whisperwood',
          marker,
          mat: markerMat,
          baseY: 2.28,
          secondaryForVeylan: true
        });
      }
    }

    // 12. Golden Destination Walk Ring & Red OSRS Target Ring
    const destGeo = new THREE.RingGeometry(0.24, 0.48, 28);
    destGeo.rotateX(-Math.PI / 2);
    this.destRing = new THREE.Mesh(
      destGeo,
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.destRing.visible = false;
    this.scene.add(this.destRing);

    this.targetRing = new THREE.Group();
    const tMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerGeo = new THREE.RingGeometry(0.68, 0.82, 32);
    outerGeo.rotateX(-Math.PI / 2);
    const innerGeo = new THREE.RingGeometry(0.42, 0.5, 24);
    innerGeo.rotateX(-Math.PI / 2);
    this.targetRing.add(new THREE.Mesh(outerGeo, tMat), new THREE.Mesh(innerGeo, tMat));
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.24), tMat);
      const a = (i * Math.PI) / 2;
      tick.position.set(Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86);
      tick.rotation.y = a;
      this.targetRing.add(tick);
    }
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    // 13. Articulated Player Knight
    this.playerRig = createSculptedPlayer(this.textures);
    this.playerGroup = this.playerRig.root;
    const px = DEFAULT_IDLE_PLAYER_POS.x;
    const pz = DEFAULT_IDLE_PLAYER_POS.z;
    this.playerGroup.position.set(px, getTerrainHeight(px, pz), pz);
    this.playerGroup.rotation.y = Math.PI;
    this.scene.add(this.playerGroup);
    this.addContactShadow(
      () => this.playerGroup.position.x,
      () => this.playerGroup.position.z,
      0.55
    );
    this.castRuneRing = createCastRuneRingMesh(this.playerCastElement);
    this.castRuneRing.visible = false;
    this.scene.add(this.castRuneRing);

    // 14. Grand South Gatehouse & Enriched Saltmere Cove (South Zone, z ∈ [+16, +62])
    // South Curtain Walls connecting corner watchtowers to twin-turret South Gatehouse (|x| <= 3.2)
    const southWallSegW = KEEP_HALF_X - SOUTH_ARCH_HALF_W;
    for (const side of [-1, 1] as const) {
      const swCx = side * (SOUTH_ARCH_HALF_W + southWallSegW * 0.5);
      const sWall = createCurtainWallSegment({
        length: southWallSegW,
        height: 4.1,
        thickness: 1.5,
        axis: 'x',
        stoneMat,
        darkStoneMat: sideWallStoneMat,
        buttressSpacing: 6.1,
        merlonSpacing: 2.6,
        buttressSide: 'both'
      });
      sWall.position.set(swCx, 0, SOUTH_WALL_Z);
      this.scene.add(sWall);
      this.addFoundationAoSkirt(swCx, SOUTH_WALL_Z, southWallSegW + 1.4, 3.6, 0, 0, 0.5);
      this.worldCollision.addBox(swCx, SOUTH_WALL_Z, southWallSegW * 0.5, 0.85, 'keep_wall', 0, `south_wall_${side < 0 ? 'w' : 'e'}`);

      const bx = side * (SOUTH_ARCH_HALF_W + 1.25);
      const sTurret = createCastleTower({
        radius: 1.56,
        height: 5.7,
        roofHeight: 2.65,
        stoneMat,
        darkStoneMat,
        roofMat: roofSlateMat,
        windowGlowMat,
        metalMat: ironMat,
        goldMat,
        bannerColor: '#2b6ca3',
        bannerAngle: 0,
        windowAngle: 0,
        hasSpire: true,
        hasBanner: true,
        hasPennant: true,
        radialSegments: 12,
        windowCount: 2,
        pilasterCount: 4
      });
      sTurret.position.set(bx, 0, SOUTH_WALL_Z);
      this.scene.add(sTurret);
      this.addRadialAoDisc(bx, SOUTH_WALL_Z, 2.4, 2.4, 0, 0.54);
      this.worldCollision.addCircle(bx, SOUTH_WALL_Z, 1.6, 'gatehouse_pier', `south_gate_pier_${side < 0 ? 'w' : 'e'}`);

      this.addStoneBrazier(side * (SOUTH_ARCH_HALF_W + 0.1), SOUTH_WALL_Z + 2.2, stoneMat, ironMat, flameMat);
      this.worldCollision.addCircle(side * (SOUTH_ARCH_HALF_W + 0.1), SOUTH_WALL_Z + 2.2, 0.45, 'brazier');
    }
    // Open sky archway between the twin South Gatehouse turrets so the south camera sightline stays completely clear

    // Saltmere Cove moody twilight indigo-teal ocean plane. Its geometry has a
    // channel for the Silverbrook River, and the river + ocean share one merged
    // water mesh with world-space ripples, so the mouth is a single continuous
    // surface at OCEAN_WATER_Y with no overlapping coplanar planes or seam.
    this.oceanWaterMesh = createUnifiedRiverOceanWaterMesh(this.textures);
    this.oceanWaterMesh.position.set(0, OCEAN_WATER_Y, OCEAN_PLANE_CENTER_Z);
    this.scene.add(this.oceanWaterMesh);
    this.riverWaterMesh = this.oceanWaterMesh;

    const coveSunA = new THREE.PointLight('#ffdca0', 3.4, 38);
    coveSunA.position.set(-10, 8.5, 30);
    const coveSunB = new THREE.PointLight('#ffe5b4', 3.6, 40);
    coveSunB.position.set(12, 9.0, 36);
    this.scene.add(coveSunA, coveSunB);

    // Coastal Lighthouse on eastern rocky headland (+24, +33)
    const lhX = 24.0;
    const lhZ = 33.0;
    const lhY = getTerrainHeight(lhX, lhZ);
    const lhGroup = new THREE.Group();
    lhGroup.position.set(lhX, lhY, lhZ);
    this.addRadialAoDisc(lhX, lhZ, 4.2, 4.2, lhY, 0.52);
    const lhRockBase = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(2.8, 2, 7.1), darkStoneMat));
    lhRockBase.scale.set(1.25, 0.55, 1.25);
    lhRockBase.position.y = 0.65;
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#cfc5b2', roughness: 0.88 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#7c2c2c', roughness: 0.86 });
    applyTwilightShader(whiteMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(crimsonMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    const lhSeg1 = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.2, 3.0, 18), whiteMat));
    lhSeg1.position.y = 2.6;
    const lhBand1 = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.75, 2.2, 18), crimsonMat));
    lhBand1.position.y = 5.2;
    const lhSeg2 = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.52, 2.4, 18), whiteMat));
    lhSeg2.position.y = 7.5;
    const lhBalcony = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.45, 0.35, 18), ironMat));
    lhBalcony.position.y = 8.85;
    const lhRail = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.06, 6, 18), ironMat);
    lhRail.rotation.x = Math.PI / 2;
    lhRail.position.y = 9.45;
    const lhGlassMat = new THREE.MeshStandardMaterial({
      color: '#fff3c4',
      emissive: '#ffbe44',
      emissiveIntensity: 2.6,
      roughness: 0.16
    });
    const lhGlass = createLighthouseLanternCrown(ironMat, lhGlassMat, 0.96, 1.65);
    lhGlass.position.y = 9.85;
    const lhRoof = castShadowMesh(new THREE.Mesh(this.createFlaredSpireGeo(1.45, 2.0, 16), crimsonMat));
    lhRoof.position.y = 10.65;
    // Soft rotating Fresnel lamp optic inside lantern crown (no harsh spotlight cone)
    const beaconPivot = new THREE.Group();
    beaconPivot.position.y = 9.85;
    const optic = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 1),
      new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.85 })
    );
    optic.position.x = 0.25;
    beaconPivot.add(optic);
    this.lighthouseBeacon = beaconPivot;
    const lhLight = new THREE.PointLight('#ffd275', 4.5, 42);
    lhLight.position.set(0, 10.0, 0);
    lhGroup.add(lhRockBase, lhSeg1, lhBand1, lhSeg2, lhBalcony, lhRail, lhGlass, lhRoof, beaconPivot, lhLight);
    this.scene.add(lhGroup);
    this.addGlowHalo(new THREE.Vector3(lhX, lhY + 9.85, lhZ), '#ffe08a', 4.8, 1.2);
    this.worldCollision.addCircle(lhX, lhZ, 2.8, 'lighthouse', 'saltmere_lighthouse');

    // 4 Stylized Timber-and-Thatch Coastal Fishing Village Huts + Drying Racks
    const thatchMat = new THREE.MeshStandardMaterial({ color: '#8c7244', roughness: 0.94 });
    const hutWallMat = new THREE.MeshStandardMaterial({ color: '#b8a382', roughness: 0.9, metalness: 0.02 });
    applyTwilightShader(thatchMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(hutWallMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    const makeFishingHut = (x: number, z: number, rotY: number, id: string) => {
      const hy = getTerrainHeight(x, z);
      const hg = new THREE.Group();
      hg.position.set(x, hy, z);
      hg.rotation.y = rotY;
      this.addFoundationAoSkirt(x, z, 4.4, 3.6, hy, rotY, 0.48);
      // Timber stilts
      for (const sx of [-1.45, 1.45]) {
        for (const sz of [-1.1, 1.1]) {
          const stilt = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 7), darkWoodMat));
          stilt.position.set(sx, 0.35, sz);
          hg.add(stilt);
        }
      }
      const deck = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.8), woodMat));
      deck.position.y = 0.85;
      const body = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.9, 2.2), hutWallMat));
      body.position.y = 1.88;
      const roof = castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.75, 4), thatchMat));
      roof.position.y = 3.6;
      roof.rotation.y = Math.PI / 4;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.1), windowGlowMat);
      win.position.set(0.65, 1.95, 1.12);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.25, 0.1), darkWoodMat);
      door.position.set(-0.55, 1.55, 1.12);
      hg.add(deck, body, roof, win, door);
      this.scene.add(hg);
      this.worldCollision.addBox(x, z, 1.95, 1.5, 'fishing_hut', rotY, id);
    };
    makeFishingHut(-9.6, 22.8, 0.18, 'hut_west_1');
    makeFishingHut(-17.8, 26.8, 0.42, 'hut_west_2');
    makeFishingHut(9.4, 22.5, -0.2, 'hut_east_1');
    makeFishingHut(17.6, 26.2, -0.38, 'hut_east_2');

    // Fish-drying racks & supply barrels beside village huts
    for (const [rx, rz, rrot] of [[-6.5, 24.4, 0.2], [6.4, 24.2, -0.2]] as Array<[number, number, number]>) {
      const rack = new THREE.Group();
      rack.position.set(rx, getTerrainHeight(rx, rz), rz);
      rack.rotation.y = rrot;
      for (const px of [-0.7, 0.7]) {
        const post = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 6), darkWoodMat));
        post.position.set(px, 0.72, 0);
        rack.add(post);
      }
      const bar = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), woodMat));
      bar.position.y = 1.32;
      rack.add(bar);
      this.scene.add(rack);
      this.worldCollision.addBox(rx, rz, 0.85, 0.25, 'drying_rack', rrot);
    }

    // Extended walkable wooden boardwalk piers over Saltmere Cove with SOLID 3D SIDE & TIP RAILINGS
    const coastalPierGroup = new THREE.Group();
    const pierDeckY = 0.24;
    const mainPierDeck = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 22.0), woodMat));
    mainPierDeck.position.set(0, pierDeckY, 41.8);
    coastalPierGroup.add(mainPierDeck);

    const westPierWing = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.2, 3.8), woodMat));
    westPierWing.position.set(-8.2, pierDeckY, 43.65);
    const eastPierWing = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.2, 3.8), woodMat));
    eastPierWing.position.set(8.2, pierDeckY, 45.65);
    coastalPierGroup.add(westPierWing, eastPierWing);

    // Register WalkableDecks (open landward entrance ONLY at main pier north end z=31; wings connect via T-junction!)
    this.worldCollision.addWalkableDeck({
      id: 'cove_main_pier',
      minX: -2.35,
      maxX: 2.35,
      minZ: 31.0,
      maxZ: 52.5,
      deckY: pierDeckY,
      entryZones: [{ minX: -2.4, maxX: 2.4, minZ: 30.2, maxZ: 32.0 }]
    });
    this.worldCollision.addWalkableDeck({
      id: 'cove_west_wing',
      minX: -14.5,
      maxX: -2.0,
      minZ: 41.5,
      maxZ: 45.8,
      deckY: pierDeckY,
      entryZones: [] // internal T-junction only
    });
    this.worldCollision.addWalkableDeck({
      id: 'cove_east_wing',
      minX: 2.0,
      maxX: 14.5,
      minZ: 43.5,
      maxZ: 47.8,
      deckY: pierDeckY,
      entryZones: [] // internal T-junction only
    });

    // Visible 3D wooden posts + horizontal rail beams + solid rail colliders
    // Main pier west edge (gap for west wing z ∈ [41.75, 45.55])
    addRailSegment(coastalPierGroup, -2.18, 31.2, -2.18, 41.75, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, -2.18, 45.55, -2.18, 52.5, pierDeckY, 'dock_rail');
    // Main pier east edge (gap for east wing z ∈ [43.75, 47.55])
    addRailSegment(coastalPierGroup, 2.18, 31.2, 2.18, 43.75, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, 2.18, 47.55, 2.18, 52.5, pierDeckY, 'dock_rail');
    // Main pier seaward tip dead-end rail
    addRailSegment(coastalPierGroup, -2.18, 52.5, 2.18, 52.5, pierDeckY, 'dock_rail');
    // West wing north/south edges + west dead-end tip
    addRailSegment(coastalPierGroup, -14.35, 41.75, -2.18, 41.75, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, -14.35, 45.55, -2.18, 45.55, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, -14.35, 41.75, -14.35, 45.55, pierDeckY, 'dock_rail');
    // East wing north/south edges + east dead-end tip
    addRailSegment(coastalPierGroup, 2.18, 43.75, 14.35, 43.75, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, 2.18, 47.55, 14.35, 47.55, pierDeckY, 'dock_rail');
    addRailSegment(coastalPierGroup, 14.35, 43.75, 14.35, 47.55, pierDeckY, 'dock_rail');

    // Pier timber pilings
    const pilingCoords: Array<[number, number]> = [
      [-1.9, 34], [1.9, 34], [-1.9, 40], [1.9, 40], [-1.9, 46], [1.9, 46], [-1.9, 51.5], [1.9, 51.5],
      [-6.5, 42.1], [-6.5, 45.2], [-13.4, 42.1], [-13.4, 45.2],
      [6.5, 44.1], [6.5, 47.2], [13.4, 44.1], [13.4, 47.2]
    ];
    for (const [px, pz] of pilingCoords) {
      const pile = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 2.2, 8), darkWoodMat));
      pile.position.set(px, -0.25, pz);
      coastalPierGroup.add(pile);
    }
    this.scene.add(coastalPierGroup);

    // Coastal pier lanterns with warm golden glow
    for (const [lx, lz] of [
      [-1.95, 34.5],
      [1.95, 34.5],
      [-1.95, 49.5],
      [1.95, 49.5],
      [-13.4, 43.6],
      [13.4, 45.6]
    ] as Array<[number, number]>) {
      this.addLanternPost(lx, lz, darkWoodMat, ironMat, windowGlowMat, '#ffd080');
    }

    // Shipwreck on western shoal (-22, +32.5)
    const swX = -22.0;
    const swZ = 32.5;
    const wreck = new THREE.Group();
    wreck.position.set(swX, getTerrainHeight(swX, swZ) + 0.25, swZ);
    wreck.rotation.set(0.14, 0.42, -0.24);
    const hull = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 7.6), darkWoodMat));
    hull.position.y = 0.7;
    const mast = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 6.2, 8), woodMat));
    mast.position.set(0.1, 3.6, -0.4);
    mast.rotation.z = 0.26;
    const spar = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.2, 6), woodMat));
    spar.rotation.z = Math.PI / 2 - 0.15;
    spar.position.set(0.5, 4.6, -0.4);
    const sailMat = new THREE.MeshStandardMaterial({ color: '#c4b89f', side: THREE.DoubleSide, roughness: 0.92 });
    applyTwilightShader(sailMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    const tatteredSail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), sailMat);
    tatteredSail.position.set(0.5, 3.6, -0.3);
    tatteredSail.rotation.y = 0.15;
    wreck.add(hull, mast, spar, tatteredSail);
    this.scene.add(wreck);
    this.worldCollision.addBox(swX, swZ, 2.1, 3.9, 'shipwreck', 0.42, 'cove_shipwreck');

    // 2 Sculpted Beached Rowboats with oars on sandy shore
    const makeRowboat = (x: number, z: number, rotY: number, id: string) => {
      const boat = new THREE.Group();
      boat.position.set(x, getTerrainHeight(x, z) + 0.12, z);
      boat.rotation.y = rotY;
      boat.rotation.x = 0.06;
      const bHull = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.42, 2.4, 10), woodMat));
      bHull.rotation.x = Math.PI / 2;
      bHull.scale.set(1.0, 1.0, 0.45);
      bHull.position.y = 0.24;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.3), darkWoodMat);
      bench.position.set(0, 0.44, 0);
      const oarL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.75, 6), darkWoodMat);
      oarL.rotation.x = Math.PI / 2;
      oarL.rotation.z = 0.18;
      oarL.position.set(0.18, 0.48, 0.1);
      boat.add(bHull, bench, oarL);
      this.scene.add(boat);
      this.worldCollision.addBox(x, z, 0.85, 1.3, 'rowboat', rotY, id);
    };
    makeRowboat(-8.8, 30.6, 0.35, 'rowboat_west');
    makeRowboat(9.6, 30.8, -0.45, 'rowboat_east');

    // 6+ Coastal fishing spots along Saltmere Cove piers & dry shore edge
    makeFishingSpot(-3.4, 40.5, 'shrimp_spot', 'Cove Shrimp Shoals', '#a5f3fc');
    makeFishingSpot(-11.8, 41.0, 'trout_spot', 'Saltmere Trout Run', '#7dd3fc');
    makeFishingSpot(11.6, 42.8, 'salmon_spot', 'Harbor Salmon Weir', '#fdba74');
    makeFishingSpot(0.0, 54.0, 'lobster_spot', 'Deep Bay Lobster Pots', '#f87171');
    makeFishingSpot(-6.4, 34.4, 'shrimp_spot', 'West Shore Shallows', '#a5f3fc');
    makeFishingSpot(6.6, 34.6, 'trout_spot', 'East Shore Shallows', '#7dd3fc');

    // 18+ Sunlit coastal palm trees & tide rock boulder clusters (ALL with solid circle colliders)
    const makePalmTree = (x: number, z: number, scale = 1.0) => {
      if (isOnPathOrPlaza(x, z)) return;
      const palm = new THREE.Group();
      const py = getTerrainHeight(x, z);
      palm.position.set(x, py, z);
      this.treeAnchorPositions.push([x, z, scale]);
      this.addRadialAoDisc(x, z, Math.max(0.95, 1.2 * scale), Math.max(0.95, 1.2 * scale), py, 0.42);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.05, 0),
        new THREE.Vector3(0.35 * scale, 1.8 * scale, 0.15 * scale),
        new THREE.Vector3(0.65 * scale, 3.6 * scale, 0.25 * scale),
        new THREE.Vector3(0.45 * scale, 4.9 * scale, 0.1 * scale)
      ]);
      const trunk = castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(curve, 12, 0.26 * scale, 0.12 * scale, 8), barkMat));
      palm.add(trunk);
      const top = curve.getPoint(1);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + x * 0.1;
        const frond = castShadowMesh(new THREE.Mesh(bowedCardGeo, oakLeafMat));
        frond.scale.set(1.25 * scale, 2.8 * scale, 1);
        frond.position.set(top.x + Math.cos(ang) * 0.95 * scale, top.y - 0.15 * scale, top.z + Math.sin(ang) * 0.95 * scale);
        frond.rotation.order = 'YXZ';
        frond.rotation.y = -ang + Math.PI * 0.5;
        frond.rotation.x = 1.25;
        palm.add(frond);
      }
      this.scene.add(palm);
      this.worldCollision.addCircle(x, z, Math.max(0.38, 0.42 * scale), 'palm_tree');
    };
    for (const [px, pz, ps] of [
      [-12.8, 20.6, 1.0], [-19.5, 22.8, 1.15], [-25.0, 26.0, 0.95], [-28.5, 30.2, 1.1],
      [-14.2, 29.8, 0.92], [-7.2, 28.4, 0.88], [-4.8, 26.2, 0.95], [-22.4, 20.2, 1.05],
      [12.5, 20.4, 1.08], [19.2, 22.4, 1.12], [25.5, 27.5, 1.0], [28.8, 30.8, 1.15],
      [15.2, 29.6, 0.95], [7.2, 28.2, 0.9], [4.6, 25.8, 0.96], [22.6, 20.5, 1.04],
      [-31.2, 26.5, 1.1], [31.5, 26.8, 1.12]
    ] as Array<[number, number, number]>) {
      makePalmTree(px, pz, ps);
    }
    for (const [rx, rz, rs] of [
      [-19.5, 33.5, 1.35], [20.5, 34.0, 1.45], [-29.0, 31.0, 2.1], [30.5, 30.0, 2.2],
      [-16.2, 31.6, 0.95], [16.8, 31.4, 1.05], [-26.2, 29.2, 1.2], [27.0, 36.2, 1.5]
    ] as Array<[number, number, number]>) {
      const rock = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(rs, 2, rx + rz), stoneMat));
      rock.scale.set(1.4, 0.72, 1.15);
      rock.position.set(rx, getTerrainHeight(rx, rz) + rs * 0.25, rz);
      this.scene.add(rock);
      this.boulderAnchorPositions.push([rx, rz, rs * 1.18]);
      this.worldCollision.addCircle(rx, rz, rs * 1.18, 'boulder');
    }

    // 15. Whisperwood & Ironcrag Ridge (North Zone, z ∈ [-62, -17])
    // Winding mossy stone path is blended seamlessly via the terrain splat shader (no rectangular slabs!)

    // Helper for Maple autumn trees
    const makeMaple = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      makeAlphaConifer(x, z, scale, mapleLeafMat, nodeId, name, 5);
    };

    // 28+ Gnarled Oak, Willow, Maple, Yew & Pine trees across Whisperwood
    const northTreeSpecs: Array<[number, number, number, 'oak' | 'willow' | 'maple' | 'yew' | 'pine', string | null, string]> = [
      [-7.2, -20.5, 1.2, 'willow', 'willow_tree', 'Twilight Willow'],
      [7.4, -21.5, 1.25, 'maple', 'maple_tree', 'Autumn Maple'],
      [-12.8, -23.5, 1.15, 'oak', 'oak_tree', 'Whisperwood Oak'],
      [12.6, -24.5, 1.28, 'willow', 'willow_tree', 'Whispering Willow'],
      [-16.2, -28.0, 1.32, 'maple', 'maple_tree', 'Crimson Maple'],
      [14.2, -29.0, 1.3, 'yew', 'yew_tree', 'Ironcrag Yew'],
      [-7.8, -27.2, 1.15, 'maple', 'maple_tree', 'Amber Maple'],
      [8.2, -31.8, 1.18, 'oak', 'oak_tree', 'Gnarled Oak'],
      [-19.5, -36.5, 1.38, 'yew', 'yew_tree', 'Shadowed Yew'],
      [17.5, -39.5, 1.35, 'willow', 'willow_tree', 'Mossy Willow'],
      [-9.2, -38.8, 1.2, 'maple', 'maple_tree', 'Twilight Maple'],
      [10.4, -36.2, 1.18, 'maple', 'maple_tree', 'Gilded Maple'],
      [-15.5, -44.2, 1.25, 'yew', 'yew_tree', 'Elder Yew'],
      [15.2, -45.5, 1.25, 'oak', 'oak_tree', 'Ironcrag Oak'],
      [-23.5, -21.0, 1.48, 'pine', null, 'Pine'],
      [23.0, -22.5, 1.45, 'pine', null, 'Pine'],
      [-26.0, -30.5, 1.52, 'pine', null, 'Pine'],
      [25.5, -33.0, 1.55, 'pine', null, 'Pine'],
      [-25.5, -41.5, 1.5, 'pine', null, 'Pine'],
      [24.8, -42.5, 1.55, 'pine', null, 'Pine'],
      [-24.0, -50.0, 1.55, 'pine', null, 'Pine'],
      [23.5, -50.5, 1.5, 'pine', null, 'Pine'],
      [-18.8, -56.0, 1.4, 'pine', null, 'Pine'],
      [19.2, -56.5, 1.42, 'pine', null, 'Pine'],
      [-6.5, -52.5, 1.25, 'yew', 'yew_tree', 'Ridge Yew'],
      [6.5, -51.5, 1.22, 'maple', 'maple_tree', 'Highland Maple'],
      [-29.5, -25.0, 1.5, 'pine', null, 'Pine'],
      [29.5, -26.0, 1.52, 'pine', null, 'Pine'],
      [-30.0, -38.0, 1.55, 'pine', null, 'Pine'],
      [30.0, -39.0, 1.55, 'pine', null, 'Pine']
    ];
    for (const [tx, tz, sc, kind, nodeId, name] of northTreeSpecs) {
      if (kind === 'maple' && nodeId) {
        makeMaple(tx, tz, sc, nodeId, name);
      } else {
        const mat = kind === 'willow' ? willowMat : kind === 'yew' ? yewMat : kind === 'oak' ? oakLeafMat : pineMat;
        makeAlphaConifer(tx, tz, sc, mat, nodeId, name, kind === 'yew' ? 6 : 5);
      }
    }

    // Weathered ancient stone ruins (broken arches, sunken sanctuary, ruined watchtowers)
    const addRuinArch = (x: number, z: number, rotY = 0) => {
      const ruin = new THREE.Group();
      ruin.position.set(x, getTerrainHeight(x, z), z);
      ruin.rotation.y = rotY;
      const pL = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.8, 0.95), darkStoneMat));
      pL.position.set(-2.2, 1.85, 0);
      const pR = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 0.95), darkStoneMat));
      pR.position.set(2.2, 1.5, 0);
      const lintel = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 1.05), stoneMat));
      lintel.position.set(-0.2, 3.7, 0);
      lintel.rotation.z = -0.07;
      ruin.add(pL, pR, lintel);
      this.scene.add(ruin);
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      this.worldCollision.addCircle(x - 2.2 * cosR, z + 2.2 * sinR, 0.68, 'ruin_pillar');
      this.worldCollision.addCircle(x + 2.2 * cosR, z - 2.2 * sinR, 0.68, 'ruin_pillar');
    };
    addRuinArch(-7.5, -30.5, 0.25);
    addRuinArch(7.0, -43.5, -0.3);
    addRuinArch(0.0, -35.5, 0.0);

    // Sunken Twilight Ruin Sanctuary (-13, -35) with broken fluted columns & runic flagstones
    const sancX = -13.0;
    const sancZ = -35.0;
    const sancY = getTerrainHeight(sancX, sancZ);
    const sancFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.16, 12), runeStoneMat);
    sancFloor.position.set(sancX, sancY + 0.05, sancZ);
    sancFloor.receiveShadow = true;
    this.scene.add(sancFloor);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const cx = sancX + Math.cos(a) * 3.5;
      const cz = sancZ + Math.sin(a) * 3.5;
      const ch = 1.6 + (i % 3) * 0.9;
      const col = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, ch, 10), stoneMat));
      col.position.set(cx, sancY + ch * 0.5, cz);
      this.scene.add(col);
      this.worldCollision.addCircle(cx, cz, 0.48, 'ruin_pillar');
    }

    // 2 Half-Collapsed Ruined Stone Watchtowers ((+18, -31) and (-20, -47))
    const addRuinedTower = (x: number, z: number, id: string) => {
      const ty = getTerrainHeight(x, z);
      const tGroup = new THREE.Group();
      tGroup.position.set(x, ty, z);
      const base = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.35, 3.8, 12, 1, false, 0, Math.PI * 1.45), darkStoneMat));
      base.position.y = 1.9;
      const rim = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.9), stoneMat));
      rim.position.set(1.5, 4.2, -0.4);
      const rubble = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(0.9, 1, x + z), stoneMat));
      rubble.scale.set(1.3, 0.55, 1.1);
      rubble.position.set(-1.3, 0.35, 1.5);
      tGroup.add(base, rim, rubble);
      this.scene.add(tGroup);
      this.worldCollision.addCircle(x, z, 2.35, 'ruined_tower', id);
    };
    addRuinedTower(18.0, -31.0, 'ruined_tower_e');
    addRuinedTower(-20.0, -47.0, 'ruined_tower_w');

    // 8+ Glowing cyan/violet/amber twilight crystals with point lights & solid colliders
    const amberCrystalMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 2.05,
      roughness: 0.18,
      metalness: 0.25,
      flatShading: true
    });
    const violetCrystalMat = new THREE.MeshStandardMaterial({
      color: '#ddd6fe',
      emissive: '#8b5cf6',
      emissiveIntensity: 2.1,
      roughness: 0.16,
      metalness: 0.28,
      flatShading: true
    });
    const crystalSpecs: Array<[number, number, string, THREE.Material]> = [
      [-9.0, -30.0, '#38bdf8', crystalMat],
      [9.2, -32.5, '#fbbf24', amberCrystalMat],
      [-13.0, -35.0, '#a78bfa', violetCrystalMat],
      [-10.2, -45.0, '#38bdf8', crystalMat],
      [8.5, -49.0, '#fbbf24', amberCrystalMat],
      [-16.2, -22.8, '#a78bfa', violetCrystalMat],
      [15.4, -38.8, '#38bdf8', crystalMat],
      [-4.2, -48.5, '#a78bfa', violetCrystalMat]
    ];
    for (const [cx, cz, hex, mat] of crystalSpecs) {
      const cy = getTerrainHeight(cx, cz);
      const cluster = new THREE.Group();
      cluster.position.set(cx, cy, cz);
      const mainShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), mat);
      mainShard.scale.set(0.62, 2.25, 0.62);
      mainShard.position.y = 1.15;
      const sideShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), mat);
      sideShard.scale.set(0.55, 1.45, 0.55);
      sideShard.position.set(0.42, 0.68, 0.25);
      sideShard.rotation.z = -0.32;
      cluster.add(mainShard, sideShard);
      this.scene.add(cluster);
      this.worldCollision.addCircle(cx, cz, 0.72, 'crystal_formation');
      const cLight = new THREE.PointLight(hex, 2.6, 15);
      cLight.position.set(cx, cy + 2.0, cz);
      this.scene.add(cLight);
      this.addGlowHalo(new THREE.Vector3(cx, cy + 1.4, cz), hex, 2.3, cx + cz);
    }

    // 12+ Ironcrag Ridge mining rock outcrops (Copper/Tin only). Iron/Coal are
    // exclusively in the Ironcrag Ridge rocky quarry outside Dawnport.
    const makeNorthOreNode = (x: number, z: number, type: OreVeinType, name: string) => {
      if (isOnPathOrPlaza(x, z)) return;
      const def = getOreVeinDef(type);
      const node = createOreBoulder({
        type,
        stoneMat: darkStoneMat,
        scale: 1.0,
        seed: x * 1.3 + z
      });
      node.position.set(x, getTerrainHeight(x, z), z);
      this.boulderAnchorPositions.push([x, z, 1.18]);
      node.add(makeHitBox(2.2, 1.6, 2.2, 0.75));
      this.scene.add(node);
      this.worldCollision.addCircle(x, z, 1.18, 'ore_rock', def.nodeId);
      this.registerInteractive(node, { type: 'gathering', id: def.nodeId, name });
    };
    makeNorthOreNode(14.5, -36.0, 'copper', 'Copper Vein');
    makeNorthOreNode(18.0, -43.5, 'tin', 'Tin Vein');
    makeNorthOreNode(-15.5, -49.0, 'copper', 'Copper Vein');
    makeNorthOreNode(15.5, -53.0, 'tin', 'Tin Vein');
    makeNorthOreNode(-10.8, -50.2, 'copper', 'Copper Vein');
    makeNorthOreNode(-18.2, -41.0, 'tin', 'Tin Vein');
    makeNorthOreNode(12.2, -56.2, 'tin', 'Tin Vein');
    makeNorthOreNode(-8.2, -56.8, 'copper', 'Copper Vein');
    makeNorthOreNode(10.8, -33.2, 'tin', 'Tin Vein');
    makeNorthOreNode(-17.8, -32.2, 'copper', 'Copper Vein');
    makeNorthOreNode(18.6, -49.8, 'tin', 'Tin Vein');
    makeNorthOreNode(-12.4, -56.0, 'copper', 'Copper Vein');

    // Ambient rugged crag boulders flanking Ironcrag Ridge (with colliders)
    for (const [bx, bz, bs] of [
      [-21.2, -31.8, 1.5], [21.6, -37.2, 1.6], [-21.5, -53.8, 1.75], [21.2, -54.5, 1.65]
    ] as Array<[number, number, number]>) {
      const crag = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(bs, 2, bx * 0.9 + bz), darkStoneMat));
      crag.scale.set(1.3, 0.9, 1.1);
      crag.position.set(bx, getTerrainHeight(bx, bz) + bs * 0.35, bz);
      this.scene.add(crag);
      this.boulderAnchorPositions.push([bx, bz, bs * 1.15]);
      this.worldCollision.addCircle(bx, bz, bs * 1.15, 'boulder');
    }

    // 15b. Distant Second Town (Dawnport Harbor) & Scenic Silverbrook Valley Wilderness
    this.buildEastWildernessAndDawnport(stoneMat, darkStoneMat, woodMat, plasterMat, roofSlateMat);

    // Soften every Keep/wilderness overlay edge (roads, pads, dirt path, boardwalks)
    // and all Dawnport patches registered by buildDawnportExpansion. One merged
    // transparent feather mesh; grass scatter is handled separately with filtering.
    this.registerKeepTerrainPatches(cobbleMat, roadMat, woodMat, dirtMat);
    this.terrainEdges.finalize(this.scene, {
      geometry: this.groundMesh.geometry,
      sampleColor: (x, z, out) => this.sampleGroundColor(x, z, out),
    getHeight: getTerrainHeight
    });
    this.buildGrassKeepouts();

    // 16. Persistent Direct-World Roaming Monsters
    this.buildRoamingMonsters();
  }

  private buildEastWildernessAndDawnport(
    stoneMat: THREE.MeshStandardMaterial,
    darkStoneMat: THREE.MeshStandardMaterial,
    timberMat: THREE.MeshStandardMaterial,
    plasterMat: THREE.MeshStandardMaterial,
    roofMat: THREE.MeshStandardMaterial
  ): void {
    const castShadowMesh = <T extends THREE.Mesh>(m: T): T => {
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    const deckWoodMat = new THREE.MeshStandardMaterial({ color: '#523722', roughness: 0.89, metalness: 0.02 });
    const railWoodMat = new THREE.MeshStandardMaterial({ color: '#442d1b', roughness: 0.9, metalness: 0.02 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#333640', roughness: 0.8, metalness: 0.34 });
    applyTwilightShader(deckWoodMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(railWoodMat, { rimStrength: 0.26, shadowStrength: 0.18, celSpecular: 0.04 });
    applyTwilightShader(darkMetalMat, { rimStrength: 0.3, shadowStrength: 0.18, celSpecular: 0.1 });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe09c',
      emissive: '#ffaa38',
      emissiveIntensity: 2.35,
      roughness: 0.18
    });
    const foliageMats = {
      oak: new THREE.MeshStandardMaterial({ color: '#3e5230', roughness: 0.88 }),
      willow: new THREE.MeshStandardMaterial({ color: '#52663b', roughness: 0.88 }),
      maple: new THREE.MeshStandardMaterial({ color: '#8f4826', roughness: 0.88 }),
      yew: new THREE.MeshStandardMaterial({ color: '#2c3d25', roughness: 0.9 }),
      magic: new THREE.MeshStandardMaterial({
        color: '#345e70',
        emissive: '#16445c',
        emissiveIntensity: 0.62,
        roughness: 0.82
      })
    };
    for (const fm of Object.values(foliageMats)) {
      applyTwilightShader(fm, { rimStrength: 0.32, shadowStrength: 0.18, celSpecular: 0.06 });
    }

    // 1. Silverbrook River water plane. The visible surface is part of the
    // unified river/ocean mesh created with the Saltmere Cove plane (see
    // createUnifiedRiverOceanWaterMesh): one continuous surface at
    // OCEAN_WATER_Y, with no overlapping coplanar planes at the harbor mouth.
    this.riverWaterMesh = this.oceanWaterMesh;

    // 2. Two Wooden River Bridges with solid 3D side railings & WalkableDeck registration
    const makeRiverBridge = (
      id: string,
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number
    ) => {
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const w = maxX - minX;
      const d = maxZ - minZ;
      const deckY = 0.28;

      const deck = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), deckWoodMat));
      deck.position.set(cx, deckY - 0.12, cz);
      this.scene.add(deck);

      // Piling supports
      for (const px of [minX + 1.1, cx, maxX - 1.1]) {
        for (const pz of [minZ + 0.35, maxZ - 0.35]) {
          const post = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.4, 7), railWoodMat));
          post.position.set(px, deckY - 0.7, pz);
          this.scene.add(post);
        }
      }

      // North & South 3D wooden railings + solid bridge_rail colliders (open at West & East ends)
      for (const side of [-1, 1]) {
        const rz = side < 0 ? minZ + 0.12 : maxZ - 0.12;
        const rail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.16), railWoodMat));
        rail.position.set(cx, deckY + 0.88, rz);
        const midRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.12), railWoodMat));
        midRail.position.set(cx, deckY + 0.48, rz);
        this.scene.add(rail, midRail);

        for (let px = minX + 0.25; px <= maxX - 0.2; px += 2.15) {
          const rPost = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), railWoodMat));
          rPost.position.set(px, deckY + 0.46, rz);
          this.scene.add(rPost);
        }

        this.worldCollision.addBox(cx, rz, w * 0.5, 0.18, 'bridge_rail', 0, `${id}_rail_${side < 0 ? 'n' : 's'}`);
      }

      this.worldCollision.addWalkableDeck({
        id,
        minX,
        maxX,
        minZ,
        maxZ,
        deckY,
        entryZones: [
          { minX: minX - 1.2, maxX: minX + 0.9, minZ: minZ + 0.25, maxZ: maxZ - 0.25 },
          { minX: maxX - 0.9, maxX: maxX + 1.2, minZ: minZ + 0.25, maxZ: maxZ - 0.25 }
        ]
      });
    };

    makeRiverBridge('silverbrook_main_bridge', 48.0, 60.0, -6.2, -1.8);
    makeRiverBridge('silverbrook_south_footbridge', 49.0, 61.0, 14.0, 17.6);

    // 3. Crossroads wrought-iron medieval streetlamps along Silverbrook Trade Road
    for (const [wx, wz] of [
      [30.5, -3.2],
      [48.0, -6.8],
      [70.5, 3.2]
    ] as Array<[number, number]>) {
      const wy = getTerrainHeight(wx, wz);
      const { group, lanternOffset } = createMedievalStreetlamp({
        ironMat: darkMetalMat,
        woodMat: railWoodMat,
        glowMat: lanternGlowMat,
        lightColor: '#ffd080',
        height: 2.55,
        armReach: 0.56
      });
      group.position.set(wx, wy, wz);
      this.scene.add(group);
      this.addGlowHalo(
        new THREE.Vector3(wx + lanternOffset.x, wy + lanternOffset.y, wz + lanternOffset.z),
        '#ffd080',
        1.65,
        wx * 0.3 + wz * 0.5
      );
      this.addContactShadow(() => wx, () => wz, 0.3);
      this.worldCollision.addCircle(wx, wz, 0.35, 'prop', `waypost_${wx}`);
    }

    // 3b. Carved wooden directional signposts at key crossroads (clear of roads & bridges)
    const signpostSpecs: Array<{
      id: string;
      x: number;
      z: number;
      arms: Array<{ label: string; direction: number }>;
    }> = [
      {
        id: 'signpost_east_gate_fork',
        x: 28.5,
        z: 2.8,
        arms: [
          { label: 'Oakhaven Keep', direction: Math.PI },
          { label: "King's Road", direction: -0.18 },
          { label: 'Dawnport', direction: 0.08 }
        ]
      },
      {
        id: 'signpost_silverbrook_bridge',
        x: 46.8,
        z: -0.4,
        arms: [
          { label: 'Dawnport', direction: 0.14 },
          { label: 'Oakhaven Keep', direction: Math.PI + 0.12 },
          { label: "King's Road", direction: -Math.PI * 0.42 }
        ]
      },
      {
        id: 'signpost_dawnport_west',
        x: 77.6,
        z: 2.6,
        arms: [
          { label: 'Dawnport', direction: -0.12 },
          { label: "King's Road", direction: Math.PI - 0.16 },
          { label: 'Oakhaven Keep', direction: Math.PI + 0.06 }
        ]
      },
      {
        id: 'signpost_south_junction',
        x: 4.6,
        z: 20.4,
        arms: [
          { label: 'Oakhaven Keep', direction: Math.PI * 0.54 },
          { label: "King's Road", direction: 0.45 },
          { label: 'Dawnport', direction: 0.12 }
        ]
      }
    ];
    for (const sp of signpostSpecs) {
      const sy = getTerrainHeight(sp.x, sp.z);
      const post = createDirectionalSignpost({
        woodMat: railWoodMat,
        darkWoodMat: deckWoodMat,
        ironMat: darkMetalMat,
        stoneMat: darkStoneMat,
        arms: sp.arms
      });
      post.position.set(sp.x, sy, sp.z);
      this.phase4Props.push(post);
      this.scene.add(post);
      this.addContactShadow(() => sp.x, () => sp.z, 0.36);
      this.worldCollision.addCircle(sp.x, sp.z, 0.34, 'prop', sp.id);
    }

    // 4. Silverbrook Valley Foraging Groves (Oak, Willow, Maple, Yew, shimmering Magic Trees)
    const addEastTree = (
      x: number,
      z: number,
      nodeId: string,
      label: string,
      kind: keyof typeof foliageMats
    ) => {
      if (isOnPathOrPlaza(x, z)) return;
      const y = getTerrainHeight(x, z);
      const grp = createSculptedTree({
        kind,
        scale: 1.0,
        seed: x * 0.7 + z * 0.3,
        barkMat: timberMat,
        foliageMat: foliageMats[kind],
        crownFoliageMat: foliageMats[kind]
      });
      grp.position.set(x, y, z);
      this.treeAnchorPositions.push([x, z, 1.0]);
      this.addRadialAoDisc(x, z, 1.35, 1.35, y, 0.48);
      this.scene.add(grp);
      this.worldCollision.addCircle(x, z, 0.72, 'tree', nodeId);
      this.registerInteractive(grp, { type: 'gathering', id: nodeId, name: label });
    };

    addEastTree(32.5, -11.5, 'oak_tree', 'Silverbrook Oak', 'oak');
    addEastTree(36.0, 9.5, 'oak_tree', 'Valley Oak', 'oak');
    addEastTree(40.0, 4.0, 'willow_tree', 'Riverbank Willow', 'willow');
    addEastTree(47.0, -14.8, 'willow_tree', 'Silverbrook Willow', 'willow');
    addEastTree(63.2, -10.5, 'maple_tree', 'Crimson Maple', 'maple');
    addEastTree(61.5, 20.5, 'maple_tree', 'Valley Maple', 'maple');
    addEastTree(59.5, -18.5, 'yew_tree', 'Elder Yew', 'yew');
    addEastTree(39.5, -15.5, 'magic_tree', 'Magic Tree', 'magic');
    // Blue magic_tree at (72.0, -2.5) removed from Dawnport's West Avenue / plaza approach.

    // 5. Silverbrook Valley Mining Outcrops (Copper/Tin only). Iron/Coal are
    // exclusively in the Ironcrag Ridge rocky quarry outside Dawnport.
    const addEastRock = (x: number, z: number, type: OreVeinType, label: string) => {
      if (isOnPathOrPlaza(x, z)) return;
      const def = getOreVeinDef(type);
      const y = getTerrainHeight(x, z);
      const grp = createOreBoulder({
        type,
        stoneMat: darkStoneMat,
        scale: 0.88,
        seed: x * 0.9 + z * 1.1
      });
      grp.position.set(x, y, z);
      this.boulderAnchorPositions.push([x, z, 0.98]);
      this.scene.add(grp);
      this.worldCollision.addCircle(x, z, 0.92, 'ore', def.nodeId);
      this.registerInteractive(grp, { type: 'gathering', id: def.nodeId, name: label });
    };

    addEastRock(35.0, -9.2, 'copper', 'Copper Vein');
    addEastRock(41.8, 11.2, 'tin', 'Tin Vein');
    addEastRock(62.8, 11.2, 'tin', 'Tin Vein');
    addEastRock(77.5, 16.5, 'copper', 'Copper Vein');
    addEastRock(62.5, -19.5, 'copper', 'Copper Vein');

    // Mossy Wayfarer Ruins in Silverbrook Valley
    for (const [rx, rz] of [
      [42.5, 3.8],
      [63.5, -1.8]
    ] as Array<[number, number]>) {
      const ry = getTerrainHeight(rx, rz);
      const pillar = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.4, 0.85), stoneMat));
      pillar.position.set(rx, ry + 1.15, rz);
      const ruinBlock = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 0.85), darkStoneMat));
      ruinBlock.position.set(rx + 1.0, ry + 0.35, rz + 0.25);
      this.scene.add(pillar, ruinBlock);
      this.addRadialAoDisc(rx + 0.35, rz, 1.55, 1.25, ry, 0.44);
      this.worldCollision.addCircle(rx, rz, 0.8, 'prop', `wayfarer_ruin_${rx}`);
    }

    // Sealed Reliquary — hidden ward chest along the Silverbrook Trade Road between towns
    const reliquaryY = getTerrainHeight(66.0, -2.0);
    const reliquaryChest = new THREE.Group();
    reliquaryChest.position.set(66.0, reliquaryY, -2.0);
    const relicBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), darkStoneMat));
    relicBase.position.y = 0.45;
    const relicLid = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.1), darkMetalMat));
    relicLid.position.y = 0.95;
    const relicTrim = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.15), stoneMat));
    relicTrim.position.y = 1.08;
    const relicSeal = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 16), new THREE.MeshStandardMaterial({ color: '#7c2d12', metalness: 0.8, roughness: 0.2 }))
    );
    relicSeal.position.set(0, 1.18, 0);
    reliquaryChest.add(relicBase, relicLid, relicTrim, relicSeal);
    this.scene.add(reliquaryChest);
    this.worldCollision.addBox(66.0, -2.0, 0.9, 0.9, 'station', 0, 'sealed_reliquary');
    this.registerInteractive(reliquaryChest, { type: 'inspect', id: 'sealed_reliquary', name: 'Sealed Reliquary' });

    // 6. Dawnport Harbor Town (center = (102, 6); core town x in [82, 136], z in [-18, +32],
    //    with the 2x expansion builder extending the footprint to x [44, 160], z [-64, 76])
    const townY = getTerrainHeight(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z);

    // Standalone Dawnport west archway at (82, 6) removed so the King's Road avenue stays clear and unobstructed.

    // Dawnport cobblestone plaza & streets are blended organically via terrain splat shader (no box/cylinder overlays!)
    const compassRing = castShadowMesh(new THREE.Mesh(new THREE.RingGeometry(2.7, 3.6, 20), darkStoneMat));
    compassRing.rotation.x = -Math.PI * 0.5;
    compassRing.position.set(DAWNPORT_CENTER_X, townY + 0.03, DAWNPORT_CENTER_Z);
    this.scene.add(compassRing);
    this.addRadialAoDisc(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z, 3.3, 3.3, townY, 0.52);

    const dawnFountain = createSculptedFountain({
      stoneMat,
      darkStoneMat,
      radius: 2.42,
      tiers: 3
    });
    dawnFountain.group.position.set(DAWNPORT_CENTER_X, townY, DAWNPORT_CENTER_Z);
    const dawnWater = createWaterMesh({
      width: dawnFountain.basinWaterDiameter,
      depth: dawnFountain.basinWaterDiameter,
      segments: 12,
      deepColor: '#0f2842',
      shallowColor: '#1f536e',
      foamColor: '#98b4c4',
      sunColor: '#ffbe6b',
      twilightColor: '#2d2552',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR,
      normalMap: this.textures.getWaterNormal(1, 1)
    });
    dawnWater.position.y = dawnFountain.basinWaterY;
    this.dawnportFountainWaterMesh = dawnWater;
    dawnFountain.group.add(dawnWater);
    this.scene.add(dawnFountain.group);
    this.worldCollision.addCircle(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z, 2.5, 'prop', 'dawnport_fountain');

    // Half-Timbered Seafarer Tavern (The Gilded Anchor) + Interactive Cooking Range/Hearth
    const tavern = createTimberFramedBuilding({
      width: 9.5,
      depth: 6.5,
      height: 4.5,
      stories: 2,
      roofStyle: 'hipped',
      doorSide: 'front',
      doorOffset: 2.35,
      hasChimney: true,
      chimneySide: -1,
      hasAwning: true,
      hasWindows: true,
      hasJetty: true,
      wallStyle: 'timber_plaster',
      stoneMat,
      darkStoneMat,
      plasterMat,
      timberMat,
      darkTimberMat: railWoodMat,
      roofMat,
      ironMat: darkMetalMat,
      windowGlowMat: lanternGlowMat
    });
    tavern.position.set(93.5, townY, -5.5);
    this.addFoundationAoSkirt(93.5, -5.5, 11.4, 8.2, townY, 0, 0.54);

    const hearthBox = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.1), darkStoneMat));
    hearthBox.position.set(0, 0.6, 3.6);
    const hearthEmber = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.45), lanternGlowMat);
    hearthEmber.position.set(0, 0.65, 4.05);
    tavern.add(hearthBox, hearthEmber);
    this.scene.add(tavern);
    this.worldCollision.addBox(93.5, -5.5, 4.7, 3.2, 'building', 0, 'dawnport_tavern');
    this.registerInteractive(hearthBox, { type: 'cooking', id: 'cook_chicken', name: 'Gilded Anchor Range' });
    this.registerInteractive(hearthEmber, { type: 'cooking', id: 'cook_chicken', name: 'Gilded Anchor Range' });

    // Stone Artisans' Guildhall + Interactive Crafting Workbench
    const guild = createTimberFramedBuilding({
      width: 9.4,
      depth: 6.4,
      height: 4.8,
      stories: 2,
      roofStyle: 'steep_spire',
      doorSide: 'back',
      hasChimney: true,
      hasWindows: true,
      wallStyle: 'dressed_stone',
      stoneMat,
      darkStoneMat,
      plasterMat,
      timberMat,
      darkTimberMat: railWoodMat,
      roofMat,
      ironMat: darkMetalMat,
      windowGlowMat: lanternGlowMat
    });
    guild.position.set(93.5, townY, 17.5);
    this.addFoundationAoSkirt(93.5, 17.5, 11.4, 8.2, townY, 0, 0.54);
    const bench = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.0), timberMat));
    bench.position.set(0, 0.45, -3.7);
    guild.add(bench);
    this.scene.add(guild);
    this.worldCollision.addBox(93.5, 17.5, 4.8, 3.3, 'building', 0, 'dawnport_guildhall');
    this.registerInteractive(bench, { type: 'crafting', id: 'craft_arrow_shafts', name: 'Artisans’ Workbench' });

    // Dawnport Smithy & Blast Furnace (Interactive Furnace + Anvil)
    const furnaceGrp = createBlacksmithForge({
      width: 2.2,
      depth: 1.9,
      height: 2.6,
      facing: '+z',
      stoneMat,
      darkStoneMat,
      woodMat: timberMat,
      darkWoodMat: railWoodMat,
      ironMat: darkMetalMat,
      hasBellows: true,
      bellowsSide: 1
    });
    furnaceGrp.position.set(109.5, townY, -5.2);
    this.addFoundationAoSkirt(109.5, -5.2, 4.2, 3.9, townY, 0, 0.5);
    this.scene.add(furnaceGrp);
    const anvil = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 0.65), darkMetalMat));
    anvil.position.set(109.5, townY + 0.42, -1.6);
    this.scene.add(anvil);
    this.worldCollision.addBox(109.5, -5.2, 1.35, 1.25, 'station', 0, 'dawnport_furnace');
    this.worldCollision.addCircle(109.5, -1.6, 0.7, 'station', 'dawnport_anvil');
    this.registerInteractive(furnaceGrp, { type: 'smithing', id: 'smelt_bronze_bar', name: 'Dawnport Blast Furnace' });
    this.registerInteractive(anvil, { type: 'smithing', id: 'forge_bronze_dagger', name: 'Dawnport Anvil' });

    // Offshore Dawnport Harbor Breakwater Lighthouse with rotating volumetric beam
    const lhX = 186.0;
    const lhZ = -4.5;
    const dawnportLh = createHarborBreakwaterLighthouse({
      stoneMat,
      darkStoneMat,
      plasterMat,
      roofMat,
      ironMat: darkMetalMat,
      timberMat,
      lanternGlowMat
    });
    dawnportLh.group.position.set(lhX, OCEAN_WATER_Y, lhZ);
    this.scene.add(dawnportLh.group);
    this.dawnportLighthouseGroup = dawnportLh.group;
    this.dawnportLighthouseBeacon = dawnportLh.beaconPivot;
    this.dawnportLighthouseBeamMats = dawnportLh.beamMaterials;
    this.addGlowHalo(
      new THREE.Vector3(lhX, OCEAN_WATER_Y + dawnportLh.lanternY, lhZ),
      '#ffe08a',
      6.4,
      1.35
    );
    this.worldCollision.addCircle(lhX, lhZ, dawnportLh.colliderRadius, 'building', 'dawnport_lighthouse');

    // Bank Booth & Market Stalls (Chandlery & Armory shops)
    const addMarketStall = (
      x: number,
      z: number,
      shopId: string,
      name: string,
      canopyColor: string,
      displayKind: MarketStallDisplayKind
    ) => {
      const grp = createMarketStall({
        width: 2.8,
        depth: 1.4,
        height: 2.4,
        canopyColor,
        stripeColor: '#d8cbb0',
        woodMat: timberMat,
        darkWoodMat: railWoodMat,
        ironMat: darkMetalMat,
        glowMat: lanternGlowMat,
        hasDisplayCrates: true,
        hasSideDrape: true,
        hasLanternHook: true,
        displayKind
      });
      grp.position.set(x, townY, z);
      this.addFoundationAoSkirt(x, z, 3.8, 2.4, townY, 0, 0.46);
      this.scene.add(grp);
      this.addContactShadow(() => x, () => z, 1.1);
      this.worldCollision.addBox(x, z, 1.5, 0.85, 'prop', 0, shopId);
      this.registerInteractive(grp, { type: 'shop', id: shopId, name });
    };

    addMarketStall(108.5, 15.8, 'dawnport_chandlery', 'Dawnport Harbor Chandlery', '#235a70', 'general');
    addMarketStall(114.2, 15.8, 'dawnport_armory', 'Dawnport Black-Iron Armory', '#353844', 'armory');

    // Dawnport Bank Chest (town center, beside the fountain & market stalls)
    const bankChest = new THREE.Group();
    bankChest.position.set(102.0, townY, 12.0);
    const chestBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), darkStoneMat));
    chestBase.position.y = 0.45;
    const chestLid = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.1), darkMetalMat));
    chestLid.position.y = 0.95;
    const chestTrim = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.15), stoneMat));
    chestTrim.position.y = 1.08;
    // Gold chest emblem on top of the bank chest (world-space bank signage)
    const bankGoldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.74, roughness: 0.32 });
    const chestEmblem = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16), bankGoldMat));
    chestEmblem.position.set(0, 1.18, 0);
    bankChest.add(chestBase, chestLid, chestTrim, chestEmblem);
    this.scene.add(bankChest);
    this.addContactShadow(() => 102.0, () => 12.0, 0.6);
    this.worldCollision.addBox(102.0, 12.0, 0.9, 0.9, 'station', 0, 'dawnport_bank');
    this.registerInteractive(bankChest, { type: 'bank', id: 'dawnport_bank', name: 'Bank Chest' });

    // Warm lantern light above the Dawnport bank chest (diegetic signage, not a shader change)
    const chestLight = new THREE.PointLight('#fde047', 3.2, 12);
    chestLight.position.set(102.0, townY + 2.55, 12.0);
    this.scene.add(chestLight);
    this.addGlowHalo(new THREE.Vector3(102.0, townY + 2.55, 12.0), '#fde047', 1.6, 5.0);

    // Dusty ledger — Sealed Reliquary clue (Dawnport Harbor, beside the fountain)
    const ledgerGroup = new THREE.Group();
    ledgerGroup.position.set(105.0, townY, 9.0);
    const ledgerStand = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), railWoodMat));
    ledgerStand.position.y = 0.35;
    const ledgerBook = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.5), darkStoneMat));
    ledgerBook.position.set(0.12, 0.7, 0);
    ledgerGroup.add(ledgerStand, ledgerBook);
    this.scene.add(ledgerGroup);
    this.worldCollision.addBox(105.0, 9.0, 0.7, 0.5, 'prop', 0, 'dawnport_ledger');
    this.registerInteractive(ledgerGroup, { type: 'inspect', id: 'dawnport_ledger', name: 'Dusty Ledger' });

    // 7. Eastern Harbor Sea & Wooden Harbor Docks (2x waterfront: water starts at x = 160.5;
    //    the pier deck x in [150, 169], z in [0, 12] is registered by the expansion builder).
    this.eastHarborWaterMesh = createWaterMesh({
      width: 145,
      depth: 210,
      segments: 36,
      deepColor: '#0e2842',
      shallowColor: '#1f536e',
      foamColor: '#98b4c4',
      sunColor: '#ffbe6b',
      twilightColor: '#2d2552',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR,
      normalMap: this.textures.getWaterNormal(1, 1),
      isOcean: true
    });
    // Start the water plane at the new shoreline (x = 160.5); width 145 centers it at 233.0.
    this.eastHarborWaterMesh.position.set(160.5 + 145 * 0.5, OCEAN_WATER_Y, 6.0);
    this.scene.add(this.eastHarborWaterMesh);

    // Harbor Fishing Spots
    const addFishingMarker = (x: number, z: number, nodeId: string, name: string) => {
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.72, 16),
        new THREE.MeshBasicMaterial({ color: '#7dd3fc', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(x, OCEAN_WATER_Y + 0.06, z);
      this.scene.add(marker);
      this.registerInteractive(marker, { type: 'gathering', id: nodeId, name });
    };
    addFishingMarker(165.0, -30.0, 'shrimp_spot', 'Harbor Shrimp Shallows');
    addFishingMarker(165.0, 30.0, 'trout_spot', 'Harbor Trout Run');
    addFishingMarker(165.0, -50.0, 'salmon_spot', 'Dawnport Salmon Shoal');
    addFishingMarker(165.0, 50.0, 'lobster_spot', 'Dawnport Lobster Pots');

    // 8. 3 New Dawnport NPCs (Harbormaster Selene, Innkeeper Bram, Master Artisan Corin)
    const dawnportNpcSpecs: Array<{
      id: string;
      name: string;
      x: number;
      z: number;
      robe: string;
      trim: string;
      questId?: string;
    }> = [
      { id: 'selene', name: 'Harbormaster Selene', x: 112.5, z: 6.0, robe: '#0f4c5c', trim: '#fbbf24', questId: 'dawnport_beacon' },
      { id: 'bram', name: 'Innkeeper Bram', x: 96.5, z: 0.5, robe: '#7c2d12', trim: '#fde68a' },
      { id: 'corin', name: 'Master Artisan Corin', x: 96.8, z: 12.2, robe: '#27272a', trim: '#38bdf8', questId: 'harbor_guild_charter' }
    ];
    for (const spec of dawnportNpcSpecs) {
      const rig = createSculptedNpc(spec, this.textures);
      rig.root.position.set(spec.x, this.getSurfaceY(spec.x, spec.z), spec.z);
      this.scene.add(rig.root);
      this.addContactShadow(() => rig.root.position.x, () => rig.root.position.z, 0.5);
      this.npcRigs.push(rig);
      this.registerInteractive(rig.root, { type: 'npc', id: spec.id, name: spec.name });

      if (spec.questId) {
        const markerMat = new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 1.25,
          roughness: 0.25,
          metalness: 0.3
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), markerMat);
        marker.position.set(0, 2.28, 0);
        rig.root.add(marker);
        this.questMarkers.push({ questId: spec.questId, marker, mat: markerMat, baseY: 2.28 });
      }
    }

    // 9. Dawnport Expansion — multi-district harbor city (src/world/dawnportExpansion.ts).
    // SceneShell stays lean: all district geometry, streets, walls, docks and collision
    // registration live in the dedicated module.
    const contactShadows = (x: number, z: number, scale: number): THREE.Mesh | null =>
      this.addContactShadow(() => x, () => z, scale);
    buildDawnportExpansion({
      scene: this.scene,
      worldCollision: this.worldCollision,
      textures: this.textures,
      castShadowMesh,
      registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) =>
        this.registerInteractive(object, interaction),
      addGlowHalo: (pos: THREE.Vector3, colorHex: string, baseScale?: number, phase?: number) =>
        this.addGlowHalo(pos, colorHex, baseScale, phase),
      addContactShadow: contactShadows,
      getTerrainHeight,
      terrainEdges: this.terrainEdges,
      registerGrassKeepout: (keepout) => {
        this.grassKeepouts.push(keepout);
      },
      materials: {
        stone: stoneMat,
        darkStone: darkStoneMat,
        timber: timberMat,
        plaster: plasterMat,
        roof: roofMat,
        deckWood: deckWoodMat,
        railWood: railWoodMat,
        darkMetal: darkMetalMat,
        lanternGlow: lanternGlowMat
      },
      townY,
      spawnAmbientNpc: (spec) => {
        const rig = createSculptedNpc(spec, this.textures);
        rig.root.position.set(spec.x, this.getSurfaceY(spec.x, spec.z), spec.z);
        this.scene.add(rig.root);
        this.npcRigs.push(rig);
        this.ambientNpcs.push({
          id: spec.id,
          rig,
          homeX: spec.x,
          homeZ: spec.z,
          curX: spec.x,
          curZ: spec.z,
          speed: spec.speed,
          radius: spec.radius,
          phase: spec.phase,
          talking: false,
          navPath: null,
          navPathIdx: 0
        });
        return rig;
      }
    });

    this.harborBobVessels = [];
    this.scene.traverse((obj) => {
      const bob = obj.userData?.harborVesselBob as
        | { baseY: number; phase: number; ampY: number; ampRoll: number; ampPitch: number }
        | undefined;
      if (bob && Number.isFinite(bob.baseY)) {
        this.harborBobVessels.push({
          obj,
          baseY: bob.baseY,
          phase: bob.phase ?? 0,
          ampY: bob.ampY ?? 0.025,
          ampRoll: bob.ampRoll ?? 0.014,
          ampPitch: bob.ampPitch ?? 0.01
        });
      }
    });

    // Unified NavGrid: instantiate before the Phase 2 ecosystem clusters so
    // the single final bake includes every ore/tree/boulder collider they add.
    this.navGrid = new NavGrid({
      minX: WORLD_MIN_X,
      maxX: WORLD_MAX_X,
      minZ: WORLD_MIN_Z,
      maxZ: WORLD_MAX_Z,
      cellSize: 0.5,
      colliderClearance: 0.65,
      worldCollision: this.worldCollision
    });

    // Phase 2 — grouped skilling groves & mining quarries. The starter zone
    // keeps Oakhaven Keep to Copper/Tin only; the Dawnport crag is Copper/Tin
    // only, and the Iron/Coal rocky quarry sits in Ironcrag Ridge strictly
    // outside Dawnport. All veins use AABB colliders, distinct ore materials,
    // gathering interactions and contact shadows.
    buildEcosystemClusters({
      scene: this.scene,
      worldCollision: this.worldCollision,
      textures: this.textures,
      castShadowMesh,
      registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) =>
        this.registerInteractive(object, interaction),
      addContactShadow: (x: number, z: number, scale: number) =>
        this.addContactShadow(() => x, () => z, scale),
      getTerrainHeight,
      windTimeUniform: this.windTimeUniform,
      addGlowHalo: (pos: THREE.Vector3, colorHex: string, baseScale?: number, phase?: number) =>
        this.addGlowHalo(pos, colorHex, baseScale, phase),
      spawnAmbientNpc: (spec) => {
        const rig = createSculptedNpc(spec, this.textures);
        rig.root.position.set(spec.x, this.getSurfaceY(spec.x, spec.z), spec.z);
        this.scene.add(rig.root);
        this.npcRigs.push(rig);
        this.ambientNpcs.push({
          id: spec.id,
          rig,
          homeX: spec.x,
          homeZ: spec.z,
          curX: spec.x,
          curZ: spec.z,
          speed: spec.speed,
          radius: spec.radius,
          phase: spec.phase,
          talking: false,
          navPath: null,
          navPathIdx: 0
        });
        return rig;
      }
    });

    // Phase 4 — Ambient Non-Combat Town & Road Life.
    buildAmbientTownLife({
      scene: this.scene,
      textures: this.textures,
      getSurfaceY: (x: number, z: number) => this.getSurfaceY(x, z),
      addContactShadow: (getX: () => number, getZ: () => number, scale: number) =>
        this.addContactShadow(getX, getZ, scale),
      registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) =>
        this.registerInteractive(object, interaction),
      spawnAmbientNpc: (spec) => {
        const rig = createSculptedNpc(spec, this.textures);
        rig.root.position.set(spec.x, this.getSurfaceY(spec.x, spec.z), spec.z);
        this.scene.add(rig.root);
        this.npcRigs.push(rig);
        this.ambientNpcs.push({
          id: spec.id,
          rig,
          homeX: spec.x,
          homeZ: spec.z,
          curX: spec.x,
          curZ: spec.z,
          speed: spec.speed,
          radius: spec.radius,
          phase: spec.phase,
          talking: false,
          navPath: null,
          navPathIdx: 0
        });
        return rig;
      }
    });

    // Modular underground Oakhaven Cellar & Keep trapdoor
    this.oakhavenCellar = buildOakhavenCellar({
      scene: this.scene,
      textures: this.textures,
      worldCollision: this.worldCollision,
      registerInteractive: (object, interaction) => this.registerInteractive(object, interaction),
      createSculptedMonster: (enemyId, enemyDef, textures) => createSculptedMonster(enemyId, enemyDef, textures)
    });
    // Explicitly rebake the unified NavGrid after cluster registration so the
    // A*/wander navigation data covers the new groves and quarry (bake is
    // idempotent and safe to call after the full world collision is known).
    rebakeNavigationGrid(this.navGrid);
  }

  private buildRoamingMonsters(): void {
    for (const spawn of [...MONSTER_SPAWNS, ...CAMP_MONSTER_SPAWNS]) {
      const def = getEnemyDef(spawn.enemyId);
      if (!def) continue;
      const rig = createSculptedMonster(spawn.enemyId, def, this.textures);
      const y = getTerrainHeight(spawn.x, spawn.z);
      rig.root.position.set(spawn.x, y, spawn.z);
      this.scene.add(rig.root);
      const enemyScale =
        spawn.enemyId === 'adamant_golem'
          ? 0.75
          : spawn.enemyId === 'meadow_cow'
            ? 0.55
            : spawn.enemyId === 'chicken' || spawn.enemyId === 'field_rat' || spawn.enemyId === 'coastal_crab'
              ? 0.35
              : 0.5;
      this.addContactShadow(
        () => rig.root.position.x,
        () => rig.root.position.z,
        enemyScale,
        () => rig.root.visible
      );

      const inst: WorldMonsterInstance = {
        spawnId: spawn.spawnId,
        enemyId: spawn.enemyId,
        name: def.name,
        combatLevel: def.combatLevel,
        rig,
        homeX: spawn.x,
        homeZ: spawn.z,
        radius: spawn.radius,
        speed: monsterSpeedFor(spawn.enemyId, spawn.speed),
        phase: spawn.phase,
        movePhase: 0,
        attackPulse: 0,
        isDead: false,
        curX: spawn.x,
        curZ: spawn.z,
        aiState: 'idle',
        leashRadius: 10.0,
        navPath: null,
        navPathIdx: 0,
        navRepath: 0,
        idleSettleTimer: 0,
        respawnTimer: -1,
        lastX: spawn.x,
        lastZ: spawn.z,
        // First life: instance id is the stable spawn id, generation 0.
        spawnGeneration: 0,
        instanceId: spawn.spawnId
      };
      this.monsters.push(inst);
      this.monsterMap.set(spawn.spawnId, inst);
      this.registerInteractive(rig.root, {
        type: 'combat',
        id: spawn.enemyId,
        spawnId: spawn.spawnId,
        name: `${def.name} (Lv-${def.combatLevel})`
      });
    }
  }

  private registerInteractive(object: THREE.Object3D, interaction: SceneInteraction): void {
    this.interactiveObjects.push({ object, interaction });
  }

  private unregisterInteractive(object: THREE.Object3D): void {
    this.interactiveObjects = this.interactiveObjects.filter((item) => item.object !== object);
  }

  private buildLootMesh(item: GroundLootItem): THREE.Group {
    const group = new THREE.Group();
    const def = getItemDef(item.itemId);
    const cat = def?.category ?? 'misc';

    if (item.itemId === 'coins' || cat === 'currency') {
      const coinMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#b45309',
        emissiveIntensity: 0.45,
        metalness: 0.85,
        roughness: 0.22
      });
      const count = item.quantity >= 25 ? 5 : item.quantity >= 8 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 10), coinMat);
        coin.position.set(((i % 2) - 0.5) * 0.1, 0.04 + i * 0.048, (i >= 2 ? 0.08 : -0.04));
        coin.castShadow = true;
        group.add(coin);
      }
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.22, 1.35, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      beam.position.y = 0.68;
      group.add(beam);
    } else if (cat === 'weapon' || cat === 'armor' || cat === 'tool') {
      const mat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        metalness: 0.82,
        roughness: 0.25,
        emissive: '#38bdf8',
        emissiveIntensity: 0.18
      });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.62), mat);
      blade.position.y = 0.14;
      blade.rotation.y = 0.6;
      const hilt = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.05, 0.06),
        new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.78, roughness: 0.3 })
      );
      hilt.position.set(-0.1, 0.14, -0.14);
      hilt.rotation.y = 0.6;
      group.add(blade, hilt);
    } else if (cat === 'ammo') {
      const shaftMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
      const tipMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.28 });
      for (const offset of [-0.08, 0, 0.08]) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 5), shaftMat);
        s.rotation.z = Math.PI / 2;
        s.position.set(0, 0.1, offset);
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.1, 4), tipMat);
        t.rotation.z = -Math.PI / 2;
        t.position.set(0.3, 0.1, offset);
        group.add(s, t);
      }
    } else if (cat === 'rune') {
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({ color: '#d8dee9', roughness: 0.55 })
      );
      stone.scale.set(1.0, 0.52, 1.0);
      stone.position.y = 0.1;
      const rune = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.09, 0),
        new THREE.MeshBasicMaterial({ color: '#67e8f9' })
      );
      rune.position.y = 0.22;
      group.add(stone, rune);
    } else if (cat === 'potion') {
      const flask = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({
          color: '#fb7185',
          emissive: '#e11d48',
          emissiveIntensity: 0.55,
          roughness: 0.18
        })
      );
      flask.position.y = 0.16;
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.14, 6),
        new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3 })
      );
      neck.position.y = 0.34;
      group.add(flask, neck);
    } else {
      // Wax-sealed scroll / relic / food pouch
      const pouch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.21, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: '#b48a5a', roughness: 0.82 })
      );
      pouch.position.y = 0.11;
      const seal = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })
      );
      seal.position.set(0, 0.16, 0.18);
      group.add(pouch, seal);
    }

    // Subtle ground highlight ring + generous invisible touch target
    const rGeo = new THREE.RingGeometry(0.24, 0.34, 18);
    rGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      rGeo,
      new THREE.MeshBasicMaterial({
        color: cat === 'currency' || item.itemId === 'coins' ? '#facc15' : '#fbbf24',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.position.y = 0.03;
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.75, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.y = 0.38;
    group.add(ring, hit);
    return group;
  }

  private syncGroundLoot(groundLoot: readonly GroundLootItem[]): void {
    const activeIds = new Set<number>(groundLoot.map((i) => i.id));

    // Remove picked-up or despawned loot visuals
    for (const [lootId, vis] of this.lootVisuals.entries()) {
      if (!activeIds.has(lootId)) {
        this.unregisterInteractive(vis.mesh);
        this.scene.remove(vis.mesh);
        vis.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const mat = child.material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.lootVisuals.delete(lootId);
      }
    }

    // Spawn new loot drops. Enemy loot spawns where the enemy died
    // (deathX/deathZ captured at death, before the monster respawns at home),
    // never at a home/respawn location or another instance's position.
    let spawnIdx = 0;
    for (const item of groundLoot) {
      if (this.lootVisuals.has(item.id)) continue;
      let bx = this.playerGroup.position.x;
      let bz = this.playerGroup.position.z;
      if (item.enemyId) {
        if (item.x !== undefined && item.z !== undefined) {
          bx = item.x;
          bz = item.z;
        } else if (this.lastDeadMonsterPos) {
          bx = this.lastDeadMonsterPos.x;
          bz = this.lastDeadMonsterPos.z;
          // Record the death coordinates on the loot record so they persist
          // instead of relying on a fragile global that can be overwritten.
          item.x = bx;
          item.z = bz;
        }
      }
      const angle = (item.id * 1.7 + spawnIdx * 1.25) % (Math.PI * 2);
      const rad = 0.35 + (spawnIdx % 3) * 0.25;
      const lx = bx + Math.cos(angle) * rad;
      const lz = bz + Math.sin(angle) * rad;
      spawnIdx++;

      const mesh = this.buildLootMesh(item);
      mesh.position.set(lx, getTerrainHeight(lx, lz), lz);
      this.scene.add(mesh);

      const def = getItemDef(item.itemId);
      const displayName = `Take ${def?.name ?? item.itemId}${item.quantity > 1 ? ` (${item.quantity})` : ''}`;
      this.registerInteractive(mesh, {
        type: 'loot',
        lootId: item.id,
        id: item.itemId,
        name: displayName
      });

      this.lootVisuals.set(item.id, {
        lootId: item.id,
        itemId: item.itemId,
        quantity: item.quantity,
        mesh,
        x: lx,
        z: lz,
        bobPhase: item.id * 0.9
      });
    }
  }

  private findInteractiveAtNdc(ndcX: number, ndcY: number): {
    interaction: SceneInteraction;
    point: THREE.Vector3;
  } | null {
    this.pointerNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const visibleRoots = this.interactiveObjects
      .filter((entry) => entry.object.visible)
      .map((entry) => entry.object);
    const intersects = this.raycaster.intersectObjects(visibleRoots, true);

    if (intersects.length > 0) {
      const hitObj = intersects[0].object;
      const found = this.interactiveObjects.find((item) => {
        let cur: THREE.Object3D | null = hitObj;
        while (cur) {
          if (cur === item.object) return true;
          cur = cur.parent;
        }
        return false;
      });
      if (found) {
        return { interaction: found.interaction, point: intersects[0].point };
      }
    }
    return null;
  }

  public isContextMenuOpen(): boolean {
    return this.contextMenuEl !== null && this.contextMenuEl.style.display !== 'none';
  }

  public getContextMenuElement(): HTMLElement | null {
    return this.contextMenuEl;
  }

  public closeContextMenu(): void {
    if (this.contextMenuEl) {
      this.contextMenuEl.style.display = 'none';
      this.contextMenuEl.innerHTML = '';
    }
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    this.activePointers.clear();
    this.isPointerDown = false;
    this.isDragging = false;
    this.isPinching = false;
  }

  public getLongPressTimer(): ReturnType<typeof setTimeout> | null {
    return this.longPressTimer;
  }

  public triggerLongPress(clientX: number, clientY: number): void {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    this.longPressTriggered = true;
    this.isDragging = false;
    this.isPointerDown = false;
    this.activePointers.clear();
    this.openContextMenu(clientX, clientY);
  }

  private initContextMenu(): void {
    if (this.contextMenuEl) return;
    const el = document.createElement('div');
    el.className = 'osrs-context-menu';
    el.style.display = 'none';
    el.setAttribute('role', 'menu');
    this.container.appendChild(el);
    this.contextMenuEl = el;

    this.onDocPointerDown = (e: PointerEvent) => {
      const targetNode = e.target as Node | null;
      const isNode = targetNode && (typeof Node === 'undefined' || targetNode instanceof Node);
      const inside = Boolean(
        this.contextMenuEl &&
          isNode &&
          typeof this.contextMenuEl.contains === 'function' &&
          this.contextMenuEl.contains(targetNode)
      );
      if (this.isContextMenuOpen() && !inside) {
        this.closeContextMenu();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.onDocPointerDown, true);
    }
  }

  private buildActionForInteraction(
    interaction: SceneInteraction,
    point: THREE.Vector3
  ): ContextMenuAction[] | null {
    switch (interaction.type) {
      case 'combat': {
        const inst = interaction.spawnId ? this.monsterMap.get(interaction.spawnId) : undefined;
        const def = interaction.id ? getEnemyDef(interaction.id) : undefined;
        const enemyName = inst?.name ?? def?.name ?? interaction.name ?? 'Enemy';
        const enemyLvl = inst?.combatLevel ?? def?.combatLevel ?? 1;
        return [
          {
            label: `Attack ${enemyName} (level-${enemyLvl})`,
            priority: 1,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'loot': {
        const vis =
          interaction.lootId !== undefined ? this.lootVisuals.get(interaction.lootId) : undefined;
        const def = interaction.id ? getItemDef(interaction.id) : undefined;
        const itemName = def?.name ?? interaction.name ?? 'Item';
        const qty = vis?.quantity ?? 1;
        const label =
          interaction.name && interaction.name.startsWith('Take ')
            ? interaction.name
            : `Take ${itemName}${qty > 1 ? ` (${qty})` : ''}`;
        return [
          {
            label,
            priority: 2,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'gathering': {
        const node = interaction.id ? getGatheringNodeDef(interaction.id) : undefined;
        const name = node?.name ?? interaction.name ?? 'Resource';
        let verb = 'Chop';
        if (node?.skill === 'woodcutting') verb = 'Chop';
        else if (node?.skill === 'mining') verb = 'Mine';
        else if (node?.skill === 'fishing') {
          verb =
            node.requiredTool === 'net' || interaction.id === 'shrimp_spot'
              ? 'Net'
              : 'Fish';
        }
        return [
          {
            label: `${verb} ${name}`,
            priority: 3,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'cooking':
      case 'smithing':
      case 'crafting': {
        const name = interaction.name ?? 'Station';
        return [
          {
            label: `Use ${name}`,
            priority: 3,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'shop': {
        const name = interaction.name ?? 'Shop';
        return [
          {
            label: `Trade ${name}`,
            priority: 3,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'bank': {
        return [
          {
            label: `Use Bank`,
            priority: 3,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'inspect': {
        if (interaction.id === 'cellar_ladder') {
          const examineInteraction: SceneInteraction = {
            type: 'inspect',
            id: `${interaction.id}_examine`,
            name: interaction.name ?? 'Cellar Ladder',
            examine:
              interaction.examine ??
              'A sturdy wooden ladder leading back up to Oakhaven Keep.'
          };
          return [
            {
              label: 'Climb-up',
              priority: 3,
              interaction,
              point,
              action: () => this.triggerInteraction(interaction, point)
            },
            {
              label: 'Exit Cellar',
              priority: 3,
              interaction,
              point,
              action: () => this.triggerInteraction(interaction, point)
            },
            {
              label: `Examine ${interaction.name ?? 'Cellar Ladder'}`,
              priority: 4,
              interaction: examineInteraction,
              point,
              action: () => this.executeInteraction(examineInteraction)
            }
          ];
        }
        let label = `Examine ${interaction.name ?? 'Object'}`;
        if (interaction.id === 'cellar_trapdoor') {
          label = 'Enter Cellar';
        } else if (interaction.id === 'cellar_provision_shelf') {
          label = 'Search Provision Shelf';
        } else if (interaction.id === 'cellar_wine_rack') {
          label = 'Search Wine Rack';
        }
        return [
          {
            label,
            priority: 3,
            interaction,
            point,
            action: () => this.triggerInteraction(interaction, point)
          }
        ];
      }
      case 'npc': {
        const name = interaction.name ?? 'NPC';
        const talkAction: ContextMenuAction = {
          label: `Talk-to ${name}`,
          priority: 4,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
        const examineInteraction: SceneInteraction = {
          type: 'inspect',
          id: `${interaction.id}_examine`,
          name,
          examine: interaction.examine
        };
        const examineAction: ContextMenuAction = {
          label: `Examine ${name}`,
          priority: 4,
          interaction: examineInteraction,
          point,
          action: () => this.triggerInteraction(examineInteraction, point)
        };
        return [talkAction, examineAction];
      }
      default:
        return null;
    }
  }

  public getActionsAtScreenPoint(clientX: number, clientY: number): ContextMenuAction[] {
    const rect = this.getContainerRect();
    const actions: ContextMenuAction[] = [];
    const seenKeys = new Set<string>();

    const width = rect.width > 0 ? rect.width : DEFAULT_STAGE_WIDTH;
    const height = rect.height > 0 ? rect.height : DEFAULT_STAGE_HEIGHT;
    const left = rect.left;
    const top = rect.top;

    const ndcX = ((clientX - left) / width) * 2 - 1;
    const ndcY = -((clientY - top) / height) * 2 + 1;
    this.pointerNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 1. Raycast ground mesh (or cellar floor) for 'Walk here'
    let groundPoint = new THREE.Vector3(0, 0, 0);
    if (this.isPlayerInCellar()) {
      const cellarPt = this.intersectCellarFloor();
      if (cellarPt) {
        groundPoint = cellarPt;
      } else {
        groundPoint.set(CELLAR_SPAWN_POS.x, CELLAR_OFFSET_Y, CELLAR_SPAWN_POS.z);
      }
    } else {
      const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
      if (groundHits.length > 0) {
        groundPoint = groundHits[0].point.clone();
      } else {
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        this.raycaster.ray.intersectPlane(groundPlane, groundPoint);
      }
    }

    // 2. Raycast through all interactive objects
    const visibleRoots = this.interactiveObjects
      .filter((entry) => entry.object.visible)
      .map((entry) => entry.object);
    const intersects = this.raycaster.intersectObjects(visibleRoots, true);

    for (const hit of intersects) {
      const found = this.interactiveObjects.find((item) => {
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur === item.object) return true;
          cur = cur.parent;
        }
        return false;
      });

      if (!found) continue;

      const { interaction } = found;
      const key =
        interaction.type === 'combat'
          ? `combat_${interaction.spawnId ?? interaction.id}`
          : interaction.type === 'loot'
            ? `loot_${interaction.lootId}`
            : `${interaction.type}_${interaction.id ?? interaction.name}`;

      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const point = hit.point.clone();
      const actionEntries = this.buildActionForInteraction(interaction, point);
      if (actionEntries) {
        for (const ae of actionEntries) actions.push(ae);
      }
    }

    // 3. Proximity fallback to screen targets (e.g. for non-mesh hits or mocked environments)
    const screenTargets = this.getInteractiveScreenTargets();
    for (const target of screenTargets) {
      const dist = Math.hypot(target.x - clientX, target.y - clientY);
      if (dist <= 36) {
        const key =
          target.type === 'combat'
            ? `combat_${target.spawnId ?? target.id}`
            : target.type === 'loot'
              ? `loot_${target.lootId}`
              : `${target.type}_${target.id ?? target.name}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const matchingInteractive = this.interactiveObjects.find(
            (item) =>
              item.interaction.type === target.type &&
              ((target.spawnId && item.interaction.spawnId === target.spawnId) ||
                (target.lootId !== undefined && item.interaction.lootId === target.lootId) ||
                (target.id && item.interaction.id === target.id))
          );
          if (matchingInteractive) {
            const center = new THREE.Vector3();
            matchingInteractive.object.getWorldPosition(center);
            const actionEntries = this.buildActionForInteraction(
              matchingInteractive.interaction,
              center
            );
            if (actionEntries) {
              for (const ae of actionEntries) actions.push(ae);
            }
          }
        }
      }
    }

    // Sort interactive actions by priority order:
    // 1: Attack, 2: Take, 3: Chop/Mine/Net/Fish/Use/Trade, 4: Talk-to
    actions.sort((a, b) => a.priority - b.priority);

    // 5. Always include 'Walk here'
    actions.push({
      label: 'Walk here',
      priority: 5,
      point: groundPoint,
      action: () => {
        soundEffects.playUiClick();
        this.moveToPosition(groundPoint.x, groundPoint.z);
      }
    });

    // 6. Always include 'Cancel'
    actions.push({
      label: 'Cancel',
      priority: 6,
      isCancel: true,
      action: () => {
        this.closeContextMenu();
      }
    });

    return actions;
  }

  public openContextMenu(clientX: number, clientY: number): void {
    if (!this.contextMenuEl) return;
    const actions = this.getActionsAtScreenPoint(clientX, clientY);
    if (actions.length === 0) return;

    this.contextMenuEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'context-menu-header';

    // When an item (loot) is long-pressed, show its full untruncated name plus
    // a compact stat/examine subtitle instead of the generic "Choose Option".
    let title = 'Choose Option';
    let subtitle: string | null = null;
    const lootAction = actions.find((act) => act.interaction?.type === 'loot');
    if (lootAction?.interaction?.id) {
      const def = getItemDef(lootAction.interaction.id);
      if (def) {
        title = def.name;
        subtitle = getItemExamineLine(def);
      }
    }

    header.innerHTML =
      `<span class="context-menu-title">${escapeHtml(title)}</span>` +
      (subtitle ? `<span class="context-menu-subtitle">${escapeHtml(subtitle)}</span>` : '');
    this.contextMenuEl.appendChild(header);

    for (const act of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `context-menu-row${act.isCancel ? ' is-cancel' : ''}`;
      btn.textContent = act.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeContextMenu();
        act.action();
      });
      this.contextMenuEl.appendChild(btn);
    }

    this.contextMenuEl.style.display = 'block';

    const rect = this.getContainerRect();
    const stageW = rect.width > 0 ? Math.min(rect.width, DEFAULT_STAGE_WIDTH) : DEFAULT_STAGE_WIDTH;
    const stageH = rect.height > 0 ? Math.min(rect.height, DEFAULT_STAGE_HEIGHT) : DEFAULT_STAGE_HEIGHT;
    const posX = clientX - rect.left;
    const posY = clientY - rect.top;

    const menuW = this.contextMenuEl.offsetWidth || 185;
    const menuH = this.contextMenuEl.offsetHeight || Math.min(stageH - 10, 24 + actions.length * 24);

    const clampedX = Math.max(2, Math.min(stageW - menuW - 2, posX));
    const clampedY = Math.max(2, Math.min(stageH - menuH - 2, posY));

    this.contextMenuEl.style.left = `${clampedX}px`;
    this.contextMenuEl.style.top = `${clampedY}px`;
  }

  private emitHoverLabel(label: string | null): void {
    if (label === this.lastHoveredLabel) return;
    this.lastHoveredLabel = label;
    this.onHoverChange?.(label);
  }

  private bindPointerEvents(canvas: HTMLElement): void {
    const getPointerPairDist = (): number => {
      const pts = Array.from(this.activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    };

    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      if (this.isContextMenuOpen()) {
        const targetNode = e.target as Node | null;
        const isNode = targetNode && (typeof Node === 'undefined' || targetNode instanceof Node);
        const inside = Boolean(
          this.contextMenuEl &&
            isNode &&
            typeof this.contextMenuEl.contains === 'function' &&
            this.contextMenuEl.contains(targetNode)
        );
        if (!inside) {
          this.closeContextMenu();
          return;
        }
      }

      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Safe no-op
      }

      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      this.longPressTriggered = false;

      if (this.activePointers.size >= 2) {
        this.isPinching = true;
        this.isDragging = true;
        this.isPointerDown = false;
        this.lastPinchDist = getPointerPairDist();
        return;
      }

      this.isPointerDown = true;
      this.isDragging = false;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      // Start long-press gesture (~350ms hold without dragging, cancelled if moved > 8px)
      const clickX = e.clientX ?? 0;
      const clickY = e.clientY ?? 0;
      this.longPressTimer = setTimeout(() => {
        this.longPressTriggered = true;
        this.isDragging = false;
        this.isPointerDown = false;
        this.openContextMenu(clickX, clickY);
      }, 350);
    });

    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.activePointers.size >= 2) {
        const curDist = getPointerPairDist();
        if (this.lastPinchDist > 4 && curDist > 4) {
          this.setTargetZoomDistance(this.targetDistance * (this.lastPinchDist / curDist), true);
        }
        this.lastPinchDist = curDist;
        return;
      }

      if (this.isPinching) return;

      if (this.isPointerDown) {
        const dx = e.clientX - this.pointerStartX;
        const dy = e.clientY - this.pointerStartY;
        if (Math.hypot(dx, dy) > 8) {
          if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
          }
          this.isDragging = true;
          canvas.style.cursor = 'grabbing';
          const deltaX = e.clientX - this.lastPointerX;
          const deltaY = e.clientY - this.lastPointerY;
          this.targetYaw -= deltaX * 0.007;
          const bounds = this.getPitchBounds(this.targetDistance);
          this.targetPitch = Math.max(
            bounds.minPitch,
            Math.min(bounds.maxPitch, this.targetPitch + deltaY * 0.006)
          );
        }
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        return;
      }

      const rect = this.getContainerRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = this.findInteractiveAtNdc(ndcX, ndcY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      this.hoveredSpawnId = hit?.interaction.type === 'combat' ? (hit.interaction.spawnId ?? null) : null;
      this.emitHoverLabel(hit?.interaction.name ?? null);
    });

    const finishPointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);

      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }

      if (this.isPinching) {
        if (this.activePointers.size < 2) {
          this.lastPinchDist = 0;
        }
        if (this.activePointers.size === 0) {
          this.isPinching = false;
          this.isDragging = false;
          this.isPointerDown = false;
        }
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // Safe no-op
        }
        return;
      }

      if (this.longPressTriggered) {
        this.longPressTriggered = false;
        this.isPointerDown = false;
        this.isDragging = false;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // Safe no-op
        }
        return;
      }

      if (this.isPointerDown && !this.isDragging) {
        this.handleTap(e.clientX, e.clientY);
      }
      this.isPointerDown = false;
      this.isDragging = false;
      canvas.style.cursor = this.lastHoveredLabel ? 'pointer' : 'grab';
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Safe no-op
      }
    };

    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);
    canvas.addEventListener('pointerleave', () => {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      if (!this.isPointerDown && !this.isPinching) {
        this.hoveredSpawnId = null;
        this.emitHoverLabel(null);
      }
    });

    canvas.addEventListener('selectstart', (e: Event) => {
      e.preventDefault();
    });

    canvas.addEventListener('contextmenu', (e: MouseEvent) => {
      e.preventDefault();
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      this.openContextMenu(e.clientX, e.clientY);
    });

    // Touch handling: always preventDefault so mobile long-press never highlights/selects screen.
    // Includes deduplicated ~350ms long-press fallback if mobile suppresses pointer events.
    canvas.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        if (!this.isContextMenuOpen()) {
          e.preventDefault();
        }
        if (e.touches.length >= 2 && !this.isPinching) {
          if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
          }
          this.touchLongPressStart = null;
          this.touchPinchActive = true;
          this.isDragging = true;
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          this.lastTouchPinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          return;
        }
        if (e.touches.length === 1) {
          const t0 = e.touches[0];
          this.touchLongPressStart = { x: t0.clientX, y: t0.clientY };
          if (!this.longPressTimer && !this.longPressTriggered) {
            const clickX = t0.clientX;
            const clickY = t0.clientY;
            this.longPressTimer = setTimeout(() => {
              this.longPressTimer = null;
              this.longPressTriggered = true;
              this.isDragging = false;
              this.isPointerDown = false;
              this.openContextMenu(clickX, clickY);
            }, 350);
          }
        }
      },
      { passive: false }
    );
    canvas.addEventListener(
      'touchmove',
      (e: TouchEvent) => {
        e.preventDefault();
        if (e.touches.length === 1 && this.touchLongPressStart) {
          const t0 = e.touches[0];
          if (
            Math.hypot(t0.clientX - this.touchLongPressStart.x, t0.clientY - this.touchLongPressStart.y) > 8
          ) {
            if (this.longPressTimer) {
              clearTimeout(this.longPressTimer);
              this.longPressTimer = null;
            }
            this.touchLongPressStart = null;
          }
        }
        if (this.touchPinchActive && e.touches.length >= 2 && !this.isPinching) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          if (this.lastTouchPinchDist > 4 && curDist > 4) {
            this.setTargetZoomDistance(this.targetDistance * (this.lastTouchPinchDist / curDist), true);
          }
          this.lastTouchPinchDist = curDist;
        }
      },
      { passive: false }
    );
    const finishTouch = (e: TouchEvent) => {
      if (!this.isContextMenuOpen()) {
        e.preventDefault();
      }
      if (e.touches.length < 2) {
        this.touchPinchActive = false;
        this.lastTouchPinchDist = 0;
      }
      if (e.touches.length === 0) {
        this.touchLongPressStart = null;
        if (this.longPressTimer) {
          clearTimeout(this.longPressTimer);
          this.longPressTimer = null;
        }
      }
    };
    canvas.addEventListener('touchend', finishTouch, { passive: false });
    canvas.addEventListener('touchcancel', finishTouch, { passive: false });

    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        this.setTargetZoomDistance(this.targetDistance * Math.exp(e.deltaY * 0.0013), true);
      },
      { passive: false }
    );
  }

  private isPlayerInCellar(): boolean {
    return Boolean(
      this.oakhavenCellar &&
        this.playerGroup &&
        isPointInCellar(this.playerGroup.position.x, this.playerGroup.position.z)
    );
  }

  private intersectCellarFloor(): THREE.Vector3 | null {
    const floorMesh = this.oakhavenCellar?.group.getObjectByName('cellar_floor_mesh');
    if (floorMesh) {
      const hits = this.raycaster.intersectObject(floorMesh, false);
      if (hits.length > 0) {
        const pt = hits[0].point.clone();
        pt.x = THREE.MathUtils.clamp(pt.x, CELLAR_BOUNDS.minX, CELLAR_BOUNDS.maxX);
        pt.z = THREE.MathUtils.clamp(pt.z, CELLAR_BOUNDS.minZ, CELLAR_BOUNDS.maxZ);
        pt.y = CELLAR_OFFSET_Y;
        return pt;
      }
    }
    const cellarPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(CELLAR_OFFSET_X, CELLAR_OFFSET_Y, CELLAR_OFFSET_Z)
    );
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(cellarPlane, pt)) {
      pt.x = THREE.MathUtils.clamp(pt.x, CELLAR_BOUNDS.minX, CELLAR_BOUNDS.maxX);
      pt.z = THREE.MathUtils.clamp(pt.z, CELLAR_BOUNDS.minZ, CELLAR_BOUNDS.maxZ);
      pt.y = CELLAR_OFFSET_Y;
      return pt;
    }
    return null;
  }

  private handleTap(clientX: number, clientY: number): void {
    const rect = this.getContainerRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const hit = this.findInteractiveAtNdc(ndcX, ndcY);
    if (hit) {
      soundEffects.playUiClick();
      this.triggerInteraction(hit.interaction, hit.point);
      return;
    }

    this.pointerNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.isPlayerInCellar()) {
      const pt = this.intersectCellarFloor();
      if (pt) {
        soundEffects.playUiClick();
        this.moveToPosition(pt.x, pt.z);
      }
      return;
    }
    const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      soundEffects.playUiClick();
      this.moveToPosition(pt.x, pt.z);
    }
  }

  private getSurfaceY(x: number, z: number): number {
    if (this.oakhavenCellar && isPointInCellar(x, z)) return CELLAR_OFFSET_Y;
    const deck = this.worldCollision.findWalkableDeck(x, z);
    if (deck) return deck.deckY;
    return isOnCoastalDock(x, z) ? Math.max(0.24, getTerrainHeight(x, z)) : getTerrainHeight(x, z);
  }

  /**
   * Attaches a shared contact-shadow disc just above ground level (y + 0.02)
   * beneath an entity or static prop. The shadow is synced to the owner's
   * X/Z and ground height every frame via ContactShadowManager.
   */
  private addContactShadow(
    getX: () => number,
    getZ: () => number,
    scale: number,
    getVisible?: () => boolean
  ): THREE.Mesh | null {
    const mesh = this.contactShadows.add(
      { getX, getZ, getGroundY: (x: number, z: number) => this.getSurfaceY(x, z), getVisible },
      scale
    );
    if (mesh) this.scene.add(mesh);
    return mesh;
  }

  /**
   * Build NavGrid A* tile waypoints from the player to a world destination.
   * The grid already encodes every building, wall, fence, tree, rock, prop and
   * water body, so A* routes around them naturally — no special-case via-points
   * are needed for docks, bridges, gatehouse arches or the fountain.
   *
   * If the destination falls inside a blocked object it is snapped to the
   * nearest walkable perimeter tile (OSRS behaviour).
   */
  private buildRouteWaypoints(destX: number, destZ: number): {
    waypoints: THREE.Vector3[];
    finalDest: { x: number; z: number };
  } {
    const inCellar = Boolean(
      this.oakhavenCellar &&
        isPointInCellar(this.playerGroup.position.x, this.playerGroup.position.z)
    );
    const grid = inCellar ? this.oakhavenCellar!.cellarNavGrid : this.navGrid;
    const clampedX = inCellar
      ? Math.max(CELLAR_BOUNDS.minX, Math.min(CELLAR_BOUNDS.maxX, destX))
      : Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, destX));
    const clampedZ = inCellar
      ? Math.max(CELLAR_BOUNDS.minZ, Math.min(CELLAR_BOUNDS.maxZ, destZ))
      : Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, destZ));

    const dest = grid
      ? grid.snapToWalkable(clampedX, clampedZ) ?? { x: clampedX, z: clampedZ }
      : { x: clampedX, z: clampedZ };

    const startX = this.playerGroup.position.x;
    const startZ = this.playerGroup.position.z;
    const path = grid ? grid.findPath(startX, startZ, dest.x, dest.z) : null;

    const waypoints: THREE.Vector3[] = [];
    if (path) {
      // Corner-cutting smoothing: drop intermediate waypoints whenever the
      // straight segment stays fully walkable, so the player cuts corners
      // instead of marching cell to cell (and avoids wasting a frame per
      // waypoint at each cell centre).
      const smoothed: NavWaypoint[] = [path[0]];
      let i = 0;
      while (i < path.length - 1) {
        let last = i + 1;
        for (let j = i + 2; j < path.length; j++) {
          if (
            this.worldCollision.isSegmentWalkable(
              path[i].x,
              path[i].z,
              path[j].x,
              path[j].z,
              ACTOR_RADIUS
            )
          ) {
            last = j;
          } else {
            break;
          }
        }
        smoothed.push(path[last]);
        i = last;
      }
      for (const wp of smoothed) {
        waypoints.push(new THREE.Vector3(wp.x, this.getSurfaceY(wp.x, wp.z), wp.z));
      }
    } else {
      waypoints.push(new THREE.Vector3(dest.x, this.getSurfaceY(dest.x, dest.z), dest.z));
    }
    return { waypoints, finalDest: dest };
  }

  /**
   * Begin following a NavGrid waypoint route. `finalDest` is the (possibly
   * snapped) destination shown by the destination ring.
   */
  private startMovement(
    waypoints: THREE.Vector3[],
    finalDest: { x: number; z: number },
    interaction: SceneInteraction | null
  ): void {
    this.moveWaypoints = waypoints.slice(1);
    this.playerTargetPos.copy(waypoints[0] ?? new THREE.Vector3(finalDest.x, 0, finalDest.z));
    this.isPlayerWalking = true;
    this.pendingInteraction = interaction;
    this.pendingTargetSpawnId = null;
    this.targetedSpawnId = null;
    this.targetRing.visible = false;

    const destY = this.getSurfaceY(finalDest.x, finalDest.z);
    this.destRing.position.set(finalDest.x, destY + 0.05, finalDest.z);
    this.destRing.scale.set(0.18, 0.18, 0.18);
    this.destRing.visible = true;
    this.destRingTimer = 0;
  }

  public moveToPosition(x: number, z: number): void {
    const { waypoints, finalDest } = this.buildRouteWaypoints(x, z);
    this.startMovement(waypoints, finalDest, null);
    this.onInteract?.({
      type: 'move',
      targetPos: new THREE.Vector3(finalDest.x, 0, finalDest.z)
    });
  }

  public setPlayerPosition(x: number, z: number, rotY?: number): void {
    const wasInCellar = this.isPlayerInCellar();
    const inCellar = Boolean(this.oakhavenCellar && isPointInCellar(x, z));
    const cx = inCellar
      ? Math.max(CELLAR_BOUNDS.minX, Math.min(CELLAR_BOUNDS.maxX, x))
      : Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, x));
    const cz = inCellar
      ? Math.max(CELLAR_BOUNDS.minZ, Math.min(CELLAR_BOUNDS.maxZ, z))
      : Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, z));
    const y = this.getSurfaceY(cx, cz);
    this.isPlayerWalking = false;
    this.moveWaypoints = [];
    this.pendingInteraction = null;
    this.pendingTargetSpawnId = null;
    this.playerGroup.position.set(cx, y, cz);
    if (typeof rotY === 'number' && Number.isFinite(rotY)) {
      this.playerGroup.rotation.y = rotY;
    }
    if (inCellar) {
      if (!wasInCellar) {
        this.savedOverworldCamera = {
          yaw: this.targetYaw,
          pitch: this.targetPitch,
          distance: this.targetDistance
        };
      }
      if (!wasInCellar || this.targetDistance > CELLAR_MAX_CAMERA_DISTANCE) {
        this.targetYaw = CELLAR_ENTRY_CAMERA_YAW;
        this.targetDistance = CELLAR_DEFAULT_CAMERA_DISTANCE;
        this.targetPitch = CELLAR_DEFAULT_CAMERA_PITCH;
        this.onZoomChange?.(this.targetDistance);
      }
    } else if (wasInCellar && this.savedOverworldCamera) {
      this.targetYaw = this.savedOverworldCamera.yaw;
      this.targetPitch = this.savedOverworldCamera.pitch;
      this.targetDistance = THREE.MathUtils.clamp(
        this.savedOverworldCamera.distance,
        MIN_CAMERA_DISTANCE,
        MAX_CAMERA_DISTANCE
      );
      this.savedOverworldCamera = null;
      this.onZoomChange?.(this.targetDistance);
    }
    this.snapCameraImmediate();
  }

  /** Current visual player pose: world position (x, y, z) and facing rotation around Y. */
  public getPlayerPose(): { x: number; y: number; z: number; rotY: number } {
    return {
      x: this.playerGroup.position.x,
      y: this.playerGroup.position.y,
      z: this.playerGroup.position.z,
      rotY: this.playerGroup.rotation.y
    };
  }

  /**
   * Teleport the player back to the original default spawn coordinates (the same
   * origin used by resolvePlayerSpawn in persistence.ts) and snap the camera
   * immediately. Clears active movement/pathing and the player's combat target.
   * Does not touch stats, gold, inventory, bank, or quests. Returns the new pose
   * so the caller can persist it to the save slot.
   */
  public respawnToDefaultSpawn(): { x: number; y: number; z: number; rotY: number } {
    this.setPlayerPosition(DEFAULT_PLAYER_X, DEFAULT_PLAYER_Z, DEFAULT_PLAYER_ROT_Y);
    this.targetedSpawnId = null;
    return this.getPlayerPose();
  }

  /**
   * Resurrect a defeated monster at its original home spawn coordinates and
   * wipe all aggro/combat state so it never respawns targeting or aggroed.
   * Only naturally aggressive enemies can re-aggro, and only when the player
   * enters their tile aggro radius (handled in the idle patrol branch).
   */
  private resurrectMonster(m: WorldMonsterInstance): void {
    m.isDead = false;
    m.respawnTimer = -1;
    // New life: fresh instance identity so stale references from the previous
    // life (combat target, pending target, aggro, retaliation timers) can
    // never match this respawned instance.
    m.spawnGeneration += 1;
    m.instanceId = `${m.spawnId}:gen${m.spawnGeneration}`;
    m.curX = m.homeX;
    m.curZ = m.homeZ;
    m.aiState = 'idle';
    m.movePhase = 0;
    m.attackPulse = 0;
    m.rig.root.position.set(m.homeX, this.getSurfaceY(m.homeX, m.homeZ), m.homeZ);
    m.rig.root.visible = true;
    // Wipe the combat target if it points at this spawn.
    if (this.targetedSpawnId === m.spawnId) {
      this.targetedSpawnId = null;
      this.pendingTargetSpawnId = null;
      this.targetRing.visible = false;
    }
    // Wipe aggro/combat state on the persistent world enemy so the monster
    // respawns fully passive; only natural proximity re-aggro can trigger it.
    const we = this.gameState?.worldEnemies?.[m.spawnId];
    if (we) {
      we.currentHp = we.maxHp;
      we.inCombat = false;
      we.aggroed = false;
      we.inAttackRange = false;
      we.attackCooldownTicks = undefined;
    }
  }

  private triggerInteraction(interaction: SceneInteraction, hitPoint: THREE.Vector3): void {
    if (interaction.type === 'combat' && interaction.spawnId) {
      const inst = this.monsterMap.get(interaction.spawnId);
      const cellarRat =
        !inst && this.oakhavenCellar
          ? this.oakhavenCellar.rats.find((r) => r.spawnId === interaction.spawnId)
          : undefined;
      const target = inst ?? cellarRat;
      if (!target || (inst && inst.isDead)) return;
      this.targetedSpawnId = target.spawnId;
      this.pendingTargetSpawnId = target.spawnId;
      // Selecting a target only sets the pending attack target and target
      // ring. Aggression (chase + retaliation) is triggered by the engine on
      // the player's first attack roll, not on tap/selection.
      const targetGroundY = inst
        ? getTerrainHeight(target.curX, target.curZ)
        : CELLAR_OFFSET_Y;
      this.targetRing.position.set(target.curX, targetGroundY + 0.05, target.curZ);
      this.targetRing.visible = true;

      const range = getWeaponRangeForStyle(this.currentCombatStyle);
      const dist = Math.hypot(
        this.playerGroup.position.x - target.curX,
        this.playerGroup.position.z - target.curZ
      );
      if (dist <= range) {
        this.isPlayerWalking = false;
        this.moveWaypoints = [];
        this.playerGroup.rotation.y = Math.atan2(
          target.curX - this.playerGroup.position.x,
          target.curZ - this.playerGroup.position.z
        );
        this.pendingInteraction = null;
        this.executeInteraction(interaction);
      } else {
        const { waypoints, finalDest } = this.buildRouteWaypoints(target.curX, target.curZ);
        this.moveWaypoints = waypoints.slice(1);
        this.playerTargetPos.copy(waypoints[0] ?? new THREE.Vector3(finalDest.x, 0, finalDest.z));
        this.isPlayerWalking = true;
        this.pendingInteraction = interaction;
        // Keep the combat target ring on the monster; targetedSpawnId stays set
        // so the update loop fires the attack once the player reaches weapon range.
      }
      return;
    }

    const gy = this.getSurfaceY(hitPoint.x, hitPoint.z);
    this.destRing.position.set(hitPoint.x, gy + 0.05, hitPoint.z);
    this.destRing.scale.set(0.2, 0.2, 0.2);
    this.destRing.visible = true;
    this.destRingTimer = 0;
    this.pendingTargetSpawnId = null;

    const dist = Math.hypot(
      this.playerGroup.position.x - hitPoint.x,
      this.playerGroup.position.z - hitPoint.z
    );
    const stopDist = interaction.type === 'loot' ? 1.4 : interaction.type === 'npc' ? 1.25 : 2.35;
    if (dist > stopDist) {
      let targetX = hitPoint.x;
      let targetZ = hitPoint.z;
      if (interaction.id === 'cellar_ladder') {
        targetX = CELLAR_SPAWN_POS.x;
        targetZ = CELLAR_SPAWN_POS.z;
      } else if (interaction.type === 'loot' || interaction.type === 'npc') {
        const dir = new THREE.Vector3(
          hitPoint.x - this.playerGroup.position.x,
          0,
          hitPoint.z - this.playerGroup.position.z
        ).normalize();
        const offsetDist = interaction.type === 'loot' ? 0.5 : 1.05;
        targetX = hitPoint.x - dir.x * offsetDist;
        targetZ = hitPoint.z - dir.z * offsetDist;
      } else {
        const stand = this.worldCollision.findStandPointOutside(
          hitPoint.x,
          hitPoint.z,
          this.playerGroup.position.x,
          this.playerGroup.position.z,
          ACTOR_RADIUS,
          0.35
        );
        targetX = stand.x;
        targetZ = stand.z;
      }
      const { waypoints, finalDest } = this.buildRouteWaypoints(targetX, targetZ);
      this.startMovement(waypoints, finalDest, interaction);
    } else {
      this.executeInteraction(interaction);
    }
  }

  private executeInteraction(interaction: SceneInteraction): void {
    if (interaction.id === 'cellar_trapdoor') {
      this.teleportToCellar();
      this.onInteract?.(interaction);
      return;
    }
    if (interaction.id === 'cellar_ladder') {
      this.teleportToOverworld();
      this.onInteract?.(interaction);
      return;
    }
    this.onInteract?.(interaction);
  }

  public teleportToCellar(): void {
    if (!this.isPlayerInCellar()) {
      this.savedOverworldCamera = {
        yaw: this.targetYaw,
        pitch: this.targetPitch,
        distance: this.targetDistance
      };
    }
    this.isPlayerWalking = false;
    this.moveWaypoints = [];
    this.pendingInteraction = null;
    this.pendingTargetSpawnId = null;
    this.playerGroup.position.set(CELLAR_SPAWN_POS.x, CELLAR_SPAWN_POS.y, CELLAR_SPAWN_POS.z);
    this.playerGroup.rotation.y = 0;
    this.targetYaw = CELLAR_ENTRY_CAMERA_YAW;
    this.targetDistance = CELLAR_DEFAULT_CAMERA_DISTANCE;
    this.targetPitch = CELLAR_DEFAULT_CAMERA_PITCH;
    if (this.gameState) {
      this.gameState.playerX = CELLAR_SPAWN_POS.x;
      this.gameState.playerY = CELLAR_SPAWN_POS.y;
      this.gameState.playerZ = CELLAR_SPAWN_POS.z;
      this.gameState.playerRotY = 0;
      this.gameState.location = 'Oakhaven Cellar';
    }
    this.onZoomChange?.(this.targetDistance);
    this.snapCameraImmediate();
    this.onHoverChange?.('You descend into the cool, dark Oakhaven Cellar.');
  }

  public teleportToOverworld(): void {
    this.isPlayerWalking = false;
    this.moveWaypoints = [];
    this.pendingInteraction = null;
    this.pendingTargetSpawnId = null;
    if (this.targetedSpawnId?.startsWith('cellar_rat_')) {
      this.targetedSpawnId = null;
      this.targetRing.visible = false;
    }
    this.playerGroup.position.set(KEEP_EXIT_POS.x, KEEP_EXIT_POS.y, KEEP_EXIT_POS.z);
    this.playerGroup.rotation.y = Math.PI * 0.5;
    if (this.savedOverworldCamera) {
      this.targetYaw = this.savedOverworldCamera.yaw;
      this.targetPitch = this.savedOverworldCamera.pitch;
      this.targetDistance = THREE.MathUtils.clamp(
        this.savedOverworldCamera.distance,
        MIN_CAMERA_DISTANCE,
        MAX_CAMERA_DISTANCE
      );
      this.savedOverworldCamera = null;
    } else {
      this.targetDistance = DEFAULT_CAMERA_DISTANCE;
      this.targetPitch = DEFAULT_CAMERA_PITCH;
    }
    if (this.gameState) {
      this.gameState.playerX = KEEP_EXIT_POS.x;
      this.gameState.playerY = KEEP_EXIT_POS.y;
      this.gameState.playerZ = KEEP_EXIT_POS.z;
      this.gameState.playerRotY = Math.PI * 0.5;
      this.gameState.location = 'Oakhaven Keep';
    }
    this.onZoomChange?.(this.targetDistance);
    this.snapCameraImmediate();
    this.onHoverChange?.('You climb back up into Oakhaven Keep.');
  }

  public setRunEnabled(enabled: boolean): void {
    this.runEnabled = enabled;
  }

  public getTargetState(): TargetStateInfo {
    const inst = this.targetedSpawnId ? this.monsterMap.get(this.targetedSpawnId) : undefined;
    return {
      targetedSpawnId: this.targetedSpawnId,
      enemyId: inst?.enemyId ?? null,
      weaponRange: getWeaponRangeForStyle(this.currentCombatStyle),
      targetRingVisible: this.targetRing.visible
    };
  }

  public getMonsterInstance(spawnId: string): WorldMonsterInstance | undefined {
    return this.monsterMap.get(spawnId);
  }



  public getMonsters(): readonly WorldMonsterInstance[] {
    return this.monsters;
  }

  public getGroundLootTargets(): GroundLootTargetInfo[] {
    return Array.from(this.lootVisuals.values()).map((v) => ({
      lootId: v.lootId,
      itemId: v.itemId,
      quantity: v.quantity,
      x: v.x,
      z: v.z
    }));
  }

  private spawnProjectile(
    kind: 'arrow' | 'spell',
    start: THREE.Vector3,
    end: THREE.Vector3,
    element?: SpellElement
  ): void {
    const resolvedElement: SpellElement | undefined =
      kind === 'spell'
        ? element ??
          resolveSpellElement(
            this.lastSyncedEquipment?.weapon?.itemId,
            this.spellCycleCounter++,
            this.gameState?.selectedSpell
          )
        : undefined;

    const built =
      kind === 'arrow'
        ? buildArrowProjectileMesh()
        : buildSpellProjectileMesh(resolvedElement ?? 'fireball');
    const group = built.group;
    const magicTrail = built.trail;

    const from = start.clone().add(new THREE.Vector3(0, kind === 'arrow' ? 1.28 : 1.42, 0));
    const to = end.clone().add(new THREE.Vector3(0, 0.9, 0));
    group.position.copy(from);
    group.lookAt(to);
    this.scene.add(group);

    const initDir = new THREE.Vector3().subVectors(to, from);
    magicTrail.update(0, from, initDir);
    this.scene.add(magicTrail.group);

    const spellPal = resolvedElement ? SPELL_ELEMENT_PALETTES[resolvedElement] : undefined;
    this.projectiles.push({
      kind,
      element: resolvedElement,
      mesh: group,
      start: from,
      end: to,
      elapsed: 0,
      duration: kind === 'arrow' ? 0.34 : (spellPal?.duration ?? 0.34),
      arcHeight: kind === 'arrow' ? 0.48 : (spellPal?.arcHeight ?? 0.24),
      magicTrail
    });
  }

  private getTargetedMonster(): WorldMonsterInstance | null {
    if (!this.targetedSpawnId) return null;
    return this.monsterMap.get(this.targetedSpawnId) ?? null;
  }

  /** Live player rig accessor (character-creation preview, tests, debug). */
  public getPlayerRig(): ArticulatedPlayerRig {
    return this.playerRig;
  }

  public syncState(state: GameState): void {
    this.currentCombatStyle = state.combatStyle;
    this.playerCombatLevel = calculateCombatLevel(state.skills);
    // Always record the latest state: resurrectMonster uses it to wipe
    // world-enemy aggro/combat state even when syncState arrives with no
    // active combat task (immediately after an enemy death).
    this.gameState = state;
    // Re-apply the full appearance on every sync so gender proportions
    // (shoulders/waist, jawline, eyelashes, fitted tunic) update live both in
    // Character Creation and in-game.
    if (state.appearance) {
      applyPlayerAppearance(this.playerRig, state.appearance);
    }
    this.lastSyncedEquipment = state.equipment;
    syncSculptedPlayerEquipment(this.playerRig, state.equipment);

    const task = state.activeTask;
    let stationKey = 'idle';
    let label = 'Oakhaven Keep';
    let isGatherOrArtisan = false;
    let ticksElapsed = 0;
    let ticksRequired = 0;

    if (task.kind === 'combat') {
      stationKey = 'combat';
      const enemy = getEnemyDef(task.enemyId);
      label = enemy ? `Combat: ${enemy.name}` : 'Combat';

      // Bind to matching monster spawn if not already targeted. Never bind to
      // a dead or respawning monster, so targetedSpawnId never points at a
      // slain enemy.
      let target = this.getTargetedMonster();
      if (!target || target.enemyId !== task.enemyId || target.isDead) {
        target = this.monsters.find((m) => m.enemyId === task.enemyId && !m.isDead) ?? null;
        this.targetedSpawnId = target?.spawnId ?? null;
      }

      const enemyHp = state.combat?.enemyHp ?? 0;
      const isDeadNow = enemyHp <= 0;
      if (target) {
        // A passive enemy tapped (or walked into weapon range) must stay idle
        // until performPlayerAttack executes the player's first attack roll
        // (hit or miss) and sets aggroed. Only then does the monster chase
        // and retaliate. Selecting the target or walking into range must not
        // provoke a passive enemy.
        const combatKey = state.combat?.spawnId ?? state.combat?.enemyId;
        const isAggroed =
          combatKey != null && state.worldEnemies?.[combatKey]?.aggroed === true;

        // Transition into death: start the level-scaled respawn timer, hide the
        // rig, and wipe the combat target so a slain enemy never respawns
        // targeted or aggroed. Respawn happens later, at the monster's home.
        if (isDeadNow && !target.isDead) {
          target.isDead = true;
          target.respawnTimer = respawnSecondsForLevel(target.combatLevel);
          target.aiState = 'idle';
          target.rig.root.visible = false;
          target.attackPulse = 0;
          target.movePhase = 0;
          this.lastDeadMonsterPos = { x: target.curX, z: target.curZ };
          if (this.targetedSpawnId === target.spawnId) {
            this.targetedSpawnId = null;
            this.pendingTargetSpawnId = null;
            this.targetRing.visible = false;
          }
        }

        if (target.isDead) {
          // Stay visually dead (rig hidden, idle) until the respawn timer
          // expires, regardless of the engine's combat-task revive bookkeeping.
          target.aiState = 'idle';
          if (target.rig.root.visible) target.rig.root.visible = false;
          this.targetRing.visible = false;
          // Never leave a slain enemy as the active combat target.
          if (this.targetedSpawnId === target.spawnId) {
            this.targetedSpawnId = null;
            this.pendingTargetSpawnId = null;
          }
        } else {
          target.aiState = isAggroed ? 'chasing' : 'idle';
          target.rig.root.visible = true;
          this.targetRing.visible = true;
          this.targetRing.position.set(
            target.curX,
            getTerrainHeight(target.curX, target.curZ) + 0.05,
            target.curZ
          );
          // The monster turns to face the player smoothly in the render loop
          // (idle wander faces the selected target; chase faces movement/player).
          // The player keeps its previous facing behavior.
          if (!this.isPlayerWalking) {
            this.playerGroup.rotation.y = Math.atan2(
              target.curX - this.playerGroup.position.x,
              target.curZ - this.playerGroup.position.z
            );
          }
        }
      }
    } else {
      // Dead monsters are NOT resurrected here: they remain dead until their
      // level-scaled respawn timer expires, then respawn at their home coords.
      if (!this.pendingTargetSpawnId) {
        this.targetedSpawnId = null;
        this.targetRing.visible = false;
      }

      // The engine clears the active combat task the instant an enemy dies, so
      // a slain monster can reach this branch with no active combat task. Make
      // sure every dead monster is marked dead in the scene: hide its 3D mesh
      // group (which also hides its contact shadow, keyed to rig.root.visible),
      // stop all movement/follow updates, and start the respawn timer so it
      // revives at its home coordinates. The overhead HP bar is hidden because
      // showEnemyHp is false once state.combat is cleared and world HP is 0.
      for (const m of this.monsters) {
        const we = state.worldEnemies ? state.worldEnemies[m.spawnId] : null;
        const isDeadNow = m.isDead || !!(we && we.currentHp <= 0);
        if (isDeadNow && !m.isDead) {
          m.isDead = true;
          m.respawnTimer = respawnSecondsForLevel(m.combatLevel);
          m.aiState = 'idle';
          m.attackPulse = 0;
          m.movePhase = 0;
          this.lastDeadMonsterPos = { x: m.curX, z: m.curZ };
        }
        if (m.isDead) {
          if (m.rig.root.visible) m.rig.root.visible = false;
          if (this.targetedSpawnId === m.spawnId) {
            this.targetedSpawnId = null;
            this.pendingTargetSpawnId = null;
            this.targetRing.visible = false;
          }
        }
      }

      if (task.kind === 'gathering') {
        isGatherOrArtisan = true;
        ticksElapsed = task.ticksElapsed;
        ticksRequired = task.ticksRequired;
        const node = getGatheringNodeDef(task.nodeId);
        stationKey = node?.skill ?? 'woodcutting';
        label = node ? node.name : 'Gathering';
      } else if (task.kind === 'cooking') {
        isGatherOrArtisan = true;
        ticksElapsed = task.ticksElapsed;
        ticksRequired = task.ticksRequired;
        stationKey = 'cooking';
        label = 'Courtyard Hearth';
      } else if (task.kind === 'smithing') {
        isGatherOrArtisan = true;
        ticksElapsed = task.ticksElapsed;
        ticksRequired = task.ticksRequired;
        stationKey = 'smithing';
        label = 'Oakhaven Forge';
      } else if (task.kind === 'crafting') {
        isGatherOrArtisan = true;
        ticksElapsed = task.ticksElapsed;
        ticksRequired = task.ticksRequired;
        const recipe = getCraftingRecipeDef(task.recipeId);
        stationKey = 'crafting';
        label = recipe ? recipe.name : 'Artisan Workbench';
      }
    }

    // Sync physical 3D ground loot drops
    this.syncGroundLoot(state.groundLoot);

    // Update floating quest status markers above NPCs
    for (const qm of this.questMarkers) {
      const progress = state.quests[qm.questId];
      if (qm.secondaryForVeylan) {
        qm.marker.visible = !!progress && progress.status === 'in_progress' && progress.stepIndex === 0;
        continue;
      }
      const status = progress?.status ?? 'not_started';
      if (status === 'completed') {
        qm.marker.visible = false;
      } else if (status === 'in_progress') {
        qm.marker.visible = true;
        qm.mat.color.set('#38bdf8');
        qm.mat.emissive.set('#0284c7');
      } else {
        qm.marker.visible = true;
        qm.mat.color.set('#fbbf24');
        qm.mat.emissive.set('#d97706');
      }
    }

    // Process newly emitted engine events
    if (state.events && state.events.length > 0) {
      for (const evt of state.events) {
        if (evt.id > this.lastEventId) {
          this.lastEventId = evt.id;
          this.handleGameEvent(evt, state);
        }
      }
    }

    // Update overhead progress & targeted enemy health bar
    this.hitsplatMgr.updatePlayerProgress(
      this.playerGroup.position,
      isGatherOrArtisan,
      label,
      ticksElapsed,
      ticksRequired
    );

    const target = this.getTargetedMonster();
    let displayEnemyPos = this.playerGroup.position;
    let showEnemyHp = false;
    let enemyName = 'Enemy';
    let currentHp = 0;
    let maxHp = 1;
    let barOffsetY = 2.15;

    if (state.combat && state.combat.enemyHp > 0 && target !== null) {
      showEnemyHp = true;
      enemyName = getEnemyDef(state.combat.enemyId)?.name ?? 'Enemy';
      currentHp = state.combat.enemyHp;
      maxHp = state.combat.enemyMaxHp;
      displayEnemyPos = target.rig.root.position;
      barOffsetY = target.rig.barOffsetY ?? 2.15;
    } else {
      // Out of combat: check if targeted or candidate monster has damaged persistent HP
      const candidate = target ?? this.monsters.find((m) => {
        const we = state.worldEnemies ? state.worldEnemies[m.spawnId] : null;
        return we && we.currentHp > 0 && we.currentHp < we.maxHp;
      });
      if (candidate) {
        const we = state.worldEnemies ? state.worldEnemies[candidate.spawnId] : null;
        if (we && we.currentHp > 0 && we.currentHp < we.maxHp) {
          showEnemyHp = true;
          enemyName = candidate.name;
          currentHp = we.currentHp;
          maxHp = we.maxHp;
          displayEnemyPos = candidate.rig.root.position;
          barOffsetY = candidate.rig.barOffsetY ?? 2.15;
        }
      }
    }

    this.hitsplatMgr.updateEnemyHealth(
      displayEnemyPos,
      showEnemyHp,
      enemyName,
      currentHp,
      maxHp,
      barOffsetY
    );

    this.currentStationKey = stationKey;

    // --- State-to-world player position sync ---------------------------------
    // Charter travel, teleport and save-load all move the player in engine
    // state (state.playerX/Z). The render loop keeps state.playerX/Z tracking
    // the live mesh during normal locomotion, so any remaining x/z mismatch is
    // an external relocation that the live 3D mesh must follow. Death respawn
    // is signaled by totalDeaths incrementing (engine/handlePlayerDeath does
    // not move state.playerX/Z).
    const mesh = this.playerGroup.position;
    const posChanged =
      Math.abs(mesh.x - state.playerX) > 1e-3 ||
      Math.abs(mesh.z - state.playerZ) > 1e-3;

    const resurrected =
      this.lastSyncedTotalDeaths != null &&
      state.stats.totalDeaths > this.lastSyncedTotalDeaths;

    if (posChanged || resurrected) {
      const x = resurrected ? DEFAULT_PLAYER_X : state.playerX;
      const z = resurrected ? DEFAULT_PLAYER_Z : state.playerZ;
      const rotY = resurrected ? DEFAULT_PLAYER_ROT_Y : state.playerRotY;
      this.setPlayerPosition(x, z, rotY);
      // Wipe the active combat target so a slain or distant enemy is not left
      // as the player's combat target after a teleport or respawn.
      if (this.targetedSpawnId) {
        this.targetedSpawnId = null;
        this.pendingTargetSpawnId = null;
        this.targetRing.visible = false;
      }
      if (resurrected) {
        // Keep engine state and the live mesh in agreement after a death respawn.
        state.playerX = DEFAULT_PLAYER_X;
        state.playerY = this.getSurfaceY(DEFAULT_PLAYER_X, DEFAULT_PLAYER_Z);
        state.playerZ = DEFAULT_PLAYER_Z;
        state.playerRotY = DEFAULT_PLAYER_ROT_Y;
        state.location = 'Oakhaven Keep';
      }
    }

    // Record the death count so the next syncState can recognize a resurrection.
    this.lastSyncedTotalDeaths = state.stats.totalDeaths;

    if (this.fallbackEl) {
      const sub = this.fallbackEl.querySelector('[data-role="fallback-activity"]');
      if (sub) sub.textContent = label;
    }
  }

  /** True when the target is within actual 3D melee range of the player. */
  private targetWithinMeleeRange(target: WorldMonsterInstance): boolean {
    const p = this.playerGroup.position;
    const t = target.rig.root.position;
    const dist = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
    return dist <= getWeaponRangeForStyle(this.currentCombatStyle);
  }

  private handleGameEvent(evt: GameEvent, state: GameState): void {
    const weaponKind = getWeaponAnimKind(state.equipment);
    const evtMeta = evt as GameEvent & { spellId?: string; style?: string; attackType?: string };
    const isMagic = isMagicCastActive(state.combatStyle, weaponKind, evtMeta);
    const isRanged =
      !isMagic &&
      (weaponKind === 'bow' ||
        state.combatStyle === 'ranged_accurate' ||
        state.combatStyle === 'longrange');
    const target = this.getTargetedMonster();
    const targetPos = target
      ? target.rig.root.position
      : this.playerGroup.position.clone().add(new THREE.Vector3(1.5, 0, 0));

    const triggerPlayerAttack = (isHit: boolean): void => {
      if (isMagic) {
        this.playerAttackKind = 'staff';
        this.playerAttackDuration = 0.95;
        this.playerAttackPulse = 1.0;
        const elem = resolveSpellElement(
          state.equipment.weapon?.itemId,
          this.spellCycleCounter++,
          evtMeta.spellId ?? state.selectedSpell
        );
        this.playerCastElement = elem;
        this.activeCastElementColor = SPELL_ELEMENT_PALETTES[elem].primary;
        if (this.castRuneRing) tintCastRuneRingMesh(this.castRuneRing, elem);
        this.pendingProjectiles.push({
          kind: 'spell',
          element: elem,
          start: this.playerGroup.position.clone(),
          end: targetPos.clone(),
          targetSpawnId: target?.spawnId ?? null,
          delay: 0.44,
          elapsed: 0
        });
        soundEffects.playSpellCast();
      } else if (isRanged) {
        this.playerAttackKind = 'bow';
        this.playerAttackDuration = 0.95;
        this.playerAttackPulse = 1.0;
        this.pendingProjectiles.push({
          kind: 'arrow',
          start: this.playerGroup.position.clone(),
          end: targetPos.clone(),
          targetSpawnId: target?.spawnId ?? null,
          delay: 0.68,
          elapsed: 0
        });
        soundEffects.playBowShoot();
      } else {
        this.playerAttackKind = 'melee';
        this.playerAttackDuration = 0.36;
        this.playerAttackPulse = 1.0;
        const variant = this.meleeSwingCounter++ % 3;
        this.activeSwingVariant = variant;
        const swingStyle: MeleeSwingStyle =
          variant === 0 ? 'overhead' : variant === 1 ? 'horizontal' : 'thrust';
        const arc = createOrientedMeleeSlashArc({
          itemId: state.equipment.weapon?.itemId ?? null,
          origin: this.playerGroup.position,
          facingYaw: this.playerGroup.rotation.y,
          swingStyle
        });
        this.scene.add(arc.mesh);
        this.slashArcs.push(arc);
        soundEffects.playCombatSwing();
        if (isHit) soundEffects.playCombatHit();
        else soundEffects.playCombatMiss();
      }
    };

    if (evt.kind === 'combat') {
      const hitMatch = evt.message.match(/You hit (.+?) for (\d+)/);
      if (hitMatch) {
        const dmg = Number(hitMatch[2]);
        // Never present a melee hit against a target outside actual melee
        // range (e.g. a fresh chicken 15 tiles away). Ranged/magic projectiles
        // use their own longer ranges and are not gated here.
        if (!isRanged && !isMagic && (!target || !this.targetWithinMeleeRange(target))) {
          return;
        }
        this.hitsplatMgr.spawnHitsplat(targetPos, dmg, true);
        triggerPlayerAttack(true);
        return;
      }

      if (evt.message.includes('You miss')) {
        this.hitsplatMgr.spawnHitsplat(targetPos, 'MISS', false);
        triggerPlayerAttack(false);
        return;
      }

      const enemyHitMatch = evt.message.match(/(.+?) hits you for (\d+)/);
      if (enemyHitMatch) {
        const attackerName = enemyHitMatch[1];
        const dmg = Number(enemyHitMatch[2]);
        const attacker =
          target ??
          this.monsters.find((m) => m.aiState === 'chasing' && m.name === attackerName) ??
          null;
        if (attacker) {
          const def = getEnemyDef(attacker.enemyId);
          const isEnemyMelee =
            def?.attackCategory !== 'ranged' && def?.attackCategory !== 'magic';
          // Never present an enemy melee hit from outside actual melee range.
          if (isEnemyMelee && !this.targetWithinMeleeRange(attacker)) {
            return;
          }
          attacker.attackPulse = 1.0;
          if (def?.attackCategory === 'ranged') {
            this.spawnProjectile('arrow', attacker.rig.root.position, this.playerGroup.position);
          } else if (def?.attackCategory === 'magic') {
            this.spawnProjectile('spell', attacker.rig.root.position, this.playerGroup.position);
          }
        }
        this.hitsplatMgr.spawnHitsplat(this.playerGroup.position, dmg, true);
        soundEffects.playCombatHit();
        return;
      }

      const enemyMissMatch = evt.message.match(/(.+?)'s attack misses you/);
      if (enemyMissMatch || evt.message.includes('misses you')) {
        const attackerName = enemyMissMatch ? enemyMissMatch[1] : null;
        const attacker =
          target ??
          (attackerName
            ? this.monsters.find((m) => m.aiState === 'chasing' && m.name === attackerName)
            : this.monsters.find((m) => m.aiState === 'chasing')) ??
          null;
        if (attacker) attacker.attackPulse = 1.0;
        this.hitsplatMgr.spawnHitsplat(this.playerGroup.position, 'MISS', false);
        soundEffects.playCombatMiss();
        return;
      }
    }

    if (evt.kind === 'heal') {
      const healMatch = evt.message.match(/\+(\d+)\s*HP/i);
      if (healMatch) {
        this.hitsplatMgr.spawnStatusSplat(this.playerGroup.position, `+${healMatch[1]} HP`, 'heal');
      }
      return;
    }

    if (evt.kind === 'skill') {
      const levelMatch = evt.message.match(/leveled up to (\d+)/);
      if (levelMatch) {
        soundEffects.playLevelUpFanfare(Number(levelMatch[1]));
        this.hitsplatMgr.spawnStatusSplat(this.playerGroup.position, 'LEVEL UP!', 'level');
        return;
      }
      const xpMatch = evt.message.match(/\(\+(\d+(?:\.\d+)?)\s+\w+\s+XP\)/i);
      if (xpMatch) {
        this.hitsplatMgr.spawnStatusSplat(this.playerGroup.position, `+${xpMatch[1]} XP`, 'xp');
      }
      if (state.activeTask.kind === 'gathering') {
        const node = getGatheringNodeDef(state.activeTask.nodeId);
        if (node?.skill === 'woodcutting') soundEffects.playWoodcutChop();
        else if (node?.skill === 'mining') soundEffects.playMinePickaxeClink();
        else if (node?.skill === 'fishing') soundEffects.playFishSplash();
      } else if (state.activeTask.kind === 'cooking' && evt.message.startsWith('Cooked')) {
        soundEffects.playCookingSizzle();
      } else if (
        state.activeTask.kind === 'smithing' &&
        (evt.message.startsWith('Smelted') || evt.message.startsWith('Forged'))
      ) {
        soundEffects.playSmithAnvilClink();
      } else if (state.activeTask.kind === 'crafting' && evt.message.startsWith('Crafted')) {
        soundEffects.playCraftTick();
      }
      return;
    }

    if (evt.kind === 'quest' && evt.message.includes('Completed quest:')) {
      soundEffects.playQuestFanfare();
      this.hitsplatMgr.spawnStatusSplat(this.playerGroup.position, 'QUEST DONE!', 'level');
      return;
    }

    if (evt.kind === 'loot') {
      const lootMatch = evt.message.match(/Looted (\d+)x ([^.]+)/);
      if (lootMatch) {
        this.hitsplatMgr.spawnStatusSplat(
          this.playerGroup.position,
          `+${lootMatch[1]} ${lootMatch[2].trim()}`,
          'loot'
        );
      }
      if (/coins|gold/i.test(evt.message)) {
        soundEffects.playCoinPickupChime();
      }
    }
  }

  public getInteractiveCatalog(): Array<{
    type: SceneInteraction['type'];
    id?: string;
    name?: string;
    spawnId?: string;
  }> {
    return this.interactiveObjects.map(({ interaction }) => ({
      type: interaction.type,
      id: interaction.id,
      name: interaction.name,
      ...(interaction.spawnId ? { spawnId: interaction.spawnId } : {})
    }));
  }

  private getContainerRect(): { width: number; height: number; left: number; top: number } {
    if (typeof this.container.getBoundingClientRect === 'function') {
      const r = this.container.getBoundingClientRect();
      return {
        width: r.width || this.container.clientWidth || DEFAULT_STAGE_WIDTH,
        height: r.height || this.container.clientHeight || DEFAULT_STAGE_HEIGHT,
        left: r.left || 0,
        top: r.top || 0
      };
    }
    return {
      width: this.container.clientWidth || DEFAULT_STAGE_WIDTH,
      height: this.container.clientHeight || DEFAULT_STAGE_HEIGHT,
      left: 0,
      top: 0
    };
  }

  public getInteractiveScreenTargets(): ScreenTargetInfo[] {
    const rect = this.getContainerRect();
    const width = rect.width;
    const height = rect.height;
    const left = rect.left;
    const top = rect.top;

    this.camera.updateMatrixWorld();
    const box = new THREE.Box3();
    const center = new THREE.Vector3();

    return this.interactiveObjects
      .filter((entry) => entry.object.visible)
      .map(({ object, interaction }) => {
        box.setFromObject(object);
        if (box.isEmpty()) object.getWorldPosition(center);
        else box.getCenter(center);
        const projected = center.clone().project(this.camera);
        const px = left + (projected.x * 0.5 + 0.5) * width;
        const py = top + (-projected.y * 0.5 + 0.5) * height;
        const inBounds =
          projected.z >= -1 &&
          projected.z <= 1 &&
          px >= left + 10 &&
          px <= left + width - 10 &&
          py >= top + 20 &&
          py <= top + height - 20;
        return {
          type: interaction.type,
          id: interaction.id,
          name: interaction.name,
          ...(interaction.spawnId ? { spawnId: interaction.spawnId } : {}),
          ...(interaction.lootId !== undefined ? { lootId: interaction.lootId } : {}),
          x: Math.round(px * 10) / 10,
          y: Math.round(py * 10) / 10,
          inBounds
        };
      });
  }

  public getWorldCollision(): WorldCollisionSystem {
    return this.worldCollision;
  }

  public getColliders(): readonly WorldCollider[] {
    return this.worldCollision.getColliders();
  }

  public getCameraState(): CameraStateInfo {
    return {
      yaw: this.orbitYaw,
      pitch: this.orbitPitch,
      pitchDeg: THREE.MathUtils.radToDeg(this.orbitPitch),
      distance: this.orbitDistance,
      targetDistance: this.targetDistance,
      focusMode: this.focusMode,
      lookAtY: this.currentLookAt.y,
      playerX: this.playerGroup.position.x,
      playerZ: this.playerGroup.position.z
    };
  }

  public getPlayerEquipmentVisual(): {
    weaponItemId: string | null;
    shieldItemId: string | null;
    headItemId: string | null;
    bodyItemId: string | null;
    legsItemId: string | null;
    capeItemId: string | null;
    weaponAnimKind: WeaponAnimKind;
    swordVisible: boolean;
    bowVisible: boolean;
    staffVisible: boolean;
    shieldVisible: boolean;
    helmVisible: boolean;
    hairVisible: boolean;
    hoodVisible: boolean;
    capeVisible: boolean;
    rightHandChildren: number;
    leftHandChildren: number;
    headSocketChildren: number;
    torsoSocketChildren: number;
    legsSocketChildren: number;
    capeSocketChildren: number;
    sockets: {
      rightHandSocket: boolean;
      leftHandSocket: boolean;
      headSocket: boolean;
      torsoSocket: boolean;
      legsSocket: boolean;
      capeSocket: boolean;
    };
  } {
    const rig = this.playerRig;
    const eq = this.lastSyncedEquipment;
    return {
      weaponItemId: eq?.weapon?.itemId ?? null,
      shieldItemId: eq?.shield?.itemId ?? null,
      headItemId: eq?.head?.itemId ?? null,
      bodyItemId: eq?.body?.itemId ?? null,
      legsItemId: eq?.legs?.itemId ?? null,
      capeItemId: eq?.cape?.itemId ?? null,
      weaponAnimKind: rig.equippedWeaponKind ?? getWeaponAnimKind(eq),
      swordVisible: rig.swordGroup.visible && rig.swordGroup.children.length > 0,
      bowVisible: rig.bowGroup.visible && rig.bowGroup.children.length > 0,
      staffVisible: rig.staffGroup.visible && rig.staffGroup.children.length > 0,
      shieldVisible: rig.shieldGroup.visible && rig.shieldGroup.children.length > 0,
      helmVisible: rig.helmGroup.visible && rig.headSocket.children.length > 0,
      hairVisible: rig.hairGroup.visible,
      hoodVisible: rig.hoodGroup.visible,
      capeVisible: rig.capeSocket.children.length > 0 && rig.capeMesh !== null,
      rightHandChildren:
        rig.swordGroup.children.length + rig.bowGroup.children.length + rig.staffGroup.children.length,
      leftHandChildren: rig.shieldGroup.children.length,
      headSocketChildren: rig.headSocket.children.length,
      torsoSocketChildren: rig.torsoSocket.children.length,
      legsSocketChildren: rig.legsSocket.children.length,
      capeSocketChildren: rig.capeSocket.children.length,
      sockets: {
        rightHandSocket: rig.rightHandSocket.name === 'rightHandSocket',
        leftHandSocket: rig.leftHandSocket.name === 'leftHandSocket',
        headSocket: rig.headSocket.name === 'headSocket',
        torsoSocket: rig.torsoSocket.name === 'torsoSocket',
        legsSocket: rig.legsSocket.name === 'legsSocket',
        capeSocket: rig.capeSocket.name === 'capeSocket'
      }
    };
  }

  public render(deltaMs: number): void {
    if (this.contextLost || this.webglContextLost) return;
    const dt = Math.min(0.1, Math.max(0.001, deltaMs / 1000));
    this.animTime += dt;
    this.windTimeUniform.value = this.animTime;
    if (this.skyMat && this.skyMat.uniforms.uTime) {
      this.skyMat.uniforms.uTime.value = this.animTime;
    }
    const hideBeams =
      this.focusMode === 'npc_dialogue' || this.focusMode === 'character_creation';
    for (let i = 0; i < this.sunbeamMeshes.length; i++) {
      this.sunbeamMeshes[i].visible = !hideBeams;
      if (this.sunbeamMats[i].uniforms.uTime) {
        this.sunbeamMats[i].uniforms.uTime.value = this.animTime;
      }
    }

    this.waterMesh?.update(dt);
    if (this.oceanWaterMesh !== this.riverWaterMesh) {
      this.oceanWaterMesh?.update(dt);
      this.riverWaterMesh?.update(dt);
    } else {
      // The river and ocean share one mesh; update it exactly once per frame so
      // its ripple time does not advance at double speed.
      this.oceanWaterMesh?.update(dt);
    }
    this.eastHarborWaterMesh?.update(dt);
    this.fountainWaterMesh?.update(dt);
    this.dawnportFountainWaterMesh?.update(dt);
    if (this.lodestoneCrystal) {
      this.lodestoneCrystal.rotation.y += dt * 0.9;
      this.lodestoneCrystal.position.y = 2.45 + Math.sin(this.animTime * 2.1) * 0.12;
    }
    if (this.lighthouseBeacon) {
      this.lighthouseBeacon.rotation.y += dt * 0.55;
    }
    if (this.dawnportLighthouseBeacon) {
      this.dawnportLighthouseBeacon.rotation.y += dt * 0.42;
    }
    for (let i = 0; i < this.dawnportLighthouseBeamMats.length; i++) {
      const uTime = this.dawnportLighthouseBeamMats[i].uniforms.uTime;
      if (uTime) uTime.value = this.animTime;
    }
    for (let i = 0; i < this.harborBobVessels.length; i++) {
      const v = this.harborBobVessels[i];
      v.obj.position.y = v.baseY + Math.sin(this.animTime * 1.15 + v.phase) * v.ampY;
      v.obj.rotation.z = Math.sin(this.animTime * 0.92 + v.phase * 1.3) * v.ampRoll;
      v.obj.rotation.x = Math.cos(this.animTime * 0.78 + v.phase * 0.8) * v.ampPitch;
    }
    this.hitsplatMgr.update(dt);
    this.oakhavenCellar?.update(dt, this.animTime, this.playerGroup?.position);

    // Decay attack pulses over per-attack duration (0.95s bow/staff, 0.36s melee)
    this.playerAttackPulse = Math.max(
      0,
      this.playerAttackPulse - dt / Math.max(0.1, this.playerAttackDuration)
    );

    // Player Movement with Gatehouse Waypoints & Dynamic Weapon Range Stop
    if (this.isPlayerWalking) {
      if (this.pendingInteraction?.type === 'combat' && this.pendingTargetSpawnId) {
        const tgt =
          this.monsterMap.get(this.pendingTargetSpawnId) ??
          this.oakhavenCellar?.rats.find((r) => r.spawnId === this.pendingTargetSpawnId);
        if (tgt && (!('isDead' in tgt) || !tgt.isDead)) {
          const range = getWeaponRangeForStyle(this.currentCombatStyle);
          const distToTarget = Math.hypot(
            tgt.curX - this.playerGroup.position.x,
            tgt.curZ - this.playerGroup.position.z
          );
          if (distToTarget <= range) {
            this.isPlayerWalking = false;
            this.moveWaypoints = [];
            this.playerGroup.rotation.y = Math.atan2(
              tgt.curX - this.playerGroup.position.x,
              tgt.curZ - this.playerGroup.position.z
            );
            const act = this.pendingInteraction;
            this.pendingInteraction = null;
            this.pendingTargetSpawnId = null;
            this.executeInteraction(act);
          }
        }
      }
    }

    if (this.isPlayerWalking) {
      const dx = this.playerTargetPos.x - this.playerGroup.position.x;
      const dz = this.playerTargetPos.z - this.playerGroup.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.1) {
        const targetRot = Math.atan2(dx, dz);
        let diff = targetRot - this.playerGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerGroup.rotation.y += diff * Math.min(1, dt * 11);

        const moveSpeed = this.runEnabled ? RUN_SPEED : WALK_SPEED;
        const step = Math.min(dist, dt * moveSpeed);
        const curX = this.playerGroup.position.x;
        const curZ = this.playerGroup.position.z;
        const wantX = curX + (dx / dist) * step;
        const wantZ = curZ + (dz / dist) * step;
        const res = this.worldCollision.resolveMovement(curX, curZ, wantX, wantZ, ACTOR_RADIUS);
        const moved = Math.hypot(res.x - curX, res.z - curZ);
        // Outer playable world boundary clamp: never let the player walk past the
        // authored world edge into empty tiling grass, even if a caller bypasses
        // resolveMovement's own clamp.
        this.playerGroup.position.x = THREE.MathUtils.clamp(res.x, WORLD_MIN_X, WORLD_MAX_X);
        this.playerGroup.position.z = THREE.MathUtils.clamp(res.z, WORLD_MIN_Z, WORLD_MAX_Z);
        this.walkTime += dt * (this.runEnabled ? 11.5 : 7.0);
        this.playerGroup.position.y = this.getSurfaceY(this.playerGroup.position.x, this.playerGroup.position.z);
        if (res.blocked && moved < 0.005) {
          if (this.moveWaypoints.length > 0) {
            this.playerTargetPos.copy(this.moveWaypoints.shift()!);
          } else {
            this.isPlayerWalking = false;
            if (this.pendingInteraction) {
              const act = this.pendingInteraction;
              this.pendingInteraction = null;
              this.pendingTargetSpawnId = null;
              this.executeInteraction(act);
            }
          }
        }
      } else if (this.moveWaypoints.length > 0) {
        const nextWp = this.moveWaypoints.shift()!;
        this.playerTargetPos.copy(nextWp);
      } else {
        this.isPlayerWalking = false;
        const px = this.playerGroup.position.x;
        const pz = this.playerGroup.position.z;
        this.playerGroup.position.y = this.getSurfaceY(px, pz);
        if (this.pendingInteraction) {
          const act = this.pendingInteraction;
          this.pendingInteraction = null;
          this.pendingTargetSpawnId = null;
          this.executeInteraction(act);
        }
      }
    } else {
      const px = this.playerGroup.position.x;
      const pz = this.playerGroup.position.z;
      this.playerGroup.position.y = this.getSurfaceY(px, pz);
    }

    // Keep the engine's authoritative player position in sync with the live
    // NavGrid movement loop so the per-tick run-energy drain (stepped in
    // GameEngine.tick) reflects actual locomotion: running drains Run Energy
    // even at 0 kg, walking or standing regenerates it, and Run auto-disables
    // at 0% via the HUD. Written without emitting so position-only updates
    // don't trigger a full HUD re-render; run-energy changes emit on the
    // engine tick and update the RN orb live.
    if (this.gameState) {
      this.gameState.playerX = this.playerGroup.position.x;
      this.gameState.playerY = this.playerGroup.position.y;
      this.gameState.playerZ = this.playerGroup.position.z;
    }

    const gatherPulse =
      !this.isPlayerWalking &&
      this.currentStationKey !== 'idle' &&
      this.currentStationKey !== 'combat'
        ? this.animTime * 5.2
        : 0;

    animateSculptedPlayer(this.playerRig, {
      dt,
      time: this.animTime,
      isWalking: this.isPlayerWalking,
      walkPhase: this.walkTime,
      combatStyle: this.currentCombatStyle,
      attackPulse: this.playerAttackPulse,
      gatherPulse,
      equippedWeaponKind:
        this.playerAttackPulse > 0.01
          ? this.playerAttackKind
          : this.playerRig.equippedWeaponKind ?? getWeaponAnimKind(this.lastSyncedEquipment),
      swingVariant: this.activeSwingVariant,
      castElementColor: this.activeCastElementColor
    });

    if (this.castRuneRing) {
      const isCasting = this.playerAttackPulse > 0.01 && this.playerAttackKind === 'staff';
      this.castRuneRing.visible = isCasting;
      if (isCasting) {
        const p = Math.max(0, Math.min(1, 1 - this.playerAttackPulse));
        const fadeIn = Math.min(1, p / 0.14);
        const fadeOut = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        const alpha = fadeIn * fadeOut;
        const pulse =
          0.9 + 0.16 * Math.sin(this.animTime * 9.5) + (p >= 0.42 && p <= 0.62 ? 0.15 : 0);
        this.castRuneRing.position.set(
          this.playerGroup.position.x,
          this.playerGroup.position.y + 0.04,
          this.playerGroup.position.z
        );
        this.castRuneRing.scale.setScalar((0.72 + 0.42 * fadeIn) * pulse);
        this.castRuneRing.rotation.y += dt * 1.9;
        const inner = this.castRuneRing.userData.innerRing as THREE.Object3D | undefined;
        if (inner) inner.rotation.z = -this.animTime * 2.8;
        const mats = this.castRuneRing.userData.materials as THREE.MeshBasicMaterial[] | undefined;
        if (mats) {
          mats[0].opacity = 0.9 * alpha;
          mats[1].opacity = 0.84 * alpha;
          mats[2].opacity = 0.24 * alpha;
        }
      }
    }

    // NPC breathing animations
    // Ambient NPC patrol wander via NavGrid waypoints (constrained by water,
    // rails, boulders, and walls — the grid already marks those blocked).
    for (const npc of this.ambientNpcs) {
      // Pause wandering while the NPC is in conversation so it never walks
      // away mid-dialogue or spins while the player talks to it.
      if (npc.talking) continue;
      // Pick a new biased walkable wander tile when the current route is done.
      // The bias avoids direct 180° reversals and prefers open ground.
      if (!npc.navPath || npc.navPathIdx >= npc.navPath.length) {
        const target = pickWanderTarget(
          this.navGrid!,
          npc.homeX,
          npc.homeZ,
          npc.radius,
          npc.rig.root.rotation.y
        );
        npc.navPath = target
          ? this.navGrid!.findPath(npc.curX, npc.curZ, target.x, target.z) ?? null
          : null;
        npc.navPathIdx = 0;
      }
      let res = { x: npc.curX, z: npc.curZ, idx: npc.navPathIdx };
      if (npc.navPath && npc.navPathIdx < npc.navPath.length) {
        res = this.advanceAlongPath(
          npc.curX, npc.curZ, npc.navPath, npc.navPathIdx, npc.speed, dt
        );
        npc.navPathIdx = res.idx;
      }
      npc.curX = res.x;
      npc.curZ = res.z;
      npc.rig.root.position.set(res.x, this.getSurfaceY(res.x, res.z), res.z);
      const dest =
        npc.navPath && npc.navPathIdx < npc.navPath.length
          ? npc.navPath[npc.navPathIdx]
          : Math.hypot(npc.curX - npc.homeX, npc.curZ - npc.homeZ) > 0.01
            ? { x: npc.homeX, z: npc.homeZ }
            : null;
      const desiredYaw = dest
        ? Math.atan2(dest.x - npc.curX, dest.z - npc.curZ)
        : npc.rig.root.rotation.y;
      npc.rig.root.rotation.y = rotateYawToward(
        npc.rig.root.rotation.y,
        desiredYaw,
        NPC_YAW_TURN_SPEED * dt
      );
    }
    // Smoothly turn an NPC to face the player during dialogue (no 180° snap).
    if (this.dialogueNpcTurn) {
      const dialogueNpc = this.npcRigs.find((r) => r.id === this.dialogueNpcTurn!.id);
      if (dialogueNpc) {
        dialogueNpc.root.rotation.y = rotateYawToward(
          dialogueNpc.root.rotation.y,
          this.dialogueNpcTurn.targetYaw,
          NPC_YAW_TURN_SPEED * dt
        );
        if (
          Math.abs(
            normalizeYawAngle(this.dialogueNpcTurn.targetYaw - dialogueNpc.root.rotation.y)
          ) < 0.01
        ) {
          this.dialogueNpcTurn = null;
        }
      } else {
        this.dialogueNpcTurn = null;
      }
    }
    for (const npc of this.npcRigs) {
      animateSculptedNpc(npc, this.animTime);
    }

    // Roaming Monster AI, Animations & Target Ring Tracking
    for (const m of this.monsters) {
      m.attackPulse = Math.max(0, m.attackPulse - dt * 2.8);
      const isMyTarget = this.targetedSpawnId === m.spawnId;

      // Teleports/respawns (or a script moving an actor) invalidate the A*
      // route; repath immediately instead of walking toward a stale waypoint.
      if (Math.hypot(m.curX - m.lastX, m.curZ - m.lastZ) > 1.5) {
        m.navPath = null;
        m.navPathIdx = 0;
        m.navRepath = 0;
        if (m.aiState === 'idle') m.idleSettleTimer = 0;
      }

      if (m.isDead) {
        m.aiState = 'idle';
        if (m.rig.root.visible) m.rig.root.visible = false;
        // Never leave a dead/respawning monster as the active combat target.
        if (this.targetedSpawnId === m.spawnId) {
          this.targetedSpawnId = null;
          this.pendingTargetSpawnId = null;
          this.targetRing.visible = false;
        }
        // Count down the level-scaled respawn timer, then resurrect at the
        // monster's original home coordinates (never where it died).
        if (m.respawnTimer > 0) {
          m.respawnTimer -= dt;
          if (m.respawnTimer <= 0) {
            this.resurrectMonster(m);
          }
        }
        animateSculptedMonster(m.rig, {
          time: this.animTime,
          isMoving: false,
          movePhase: m.movePhase,
          attackPulse: m.attackPulse,
          isDead: true
        });
        m.lastX = m.curX;
        m.lastZ = m.curZ;
        continue;
      }

      const distFromHome = Math.hypot(m.curX - m.homeX, m.curZ - m.homeZ);

      if (m.aiState === 'chasing') {
        if (distFromHome > m.leashRadius) {
          // Exceeded leash distance -> drop aggro and return calmly without resetting HP
          m.aiState = 'returning';
          this.lastPursuitSync.set(m.spawnId, 'false:false');
          this.onEnemyLeash?.(m.spawnId);
          const wasTargeted = this.targetedSpawnId === m.spawnId;
          if (wasTargeted) {
            this.targetedSpawnId = null;
            this.targetRing.visible = false;
          }
          if (this.onInteract && wasTargeted) {
            this.onInteract({ type: 'move' });
          }
        } else {
          // Actively chase player across navigable terrain. Enemies close to
          // weapon range before attacking and never strike from out of range;
          // beyond leash they drop aggro. Distance is strict 3D tile distance.
          const playerPos = this.playerGroup.position;
          const enemyPos = m.rig.root.position;
          const dx = playerPos.x - m.curX;
          const dz = playerPos.z - m.curZ;
          const distToPlayer = Math.hypot(dx, playerPos.y - enemyPos.y, dz);
          const enemyDef = getEnemyDef(m.enemyId);
          const isRangedOrMagic =
            enemyDef?.attackCategory === 'ranged' || enemyDef?.attackCategory === 'magic';
          const attackRange = isRangedOrMagic ? ENEMY_RANGED_RANGE_TILES : ENEMY_MELEE_RANGE_TILES;
          const inAttackRange = distToPlayer <= attackRange;

          const pursuitKey = `true:${inAttackRange}`;
          if (this.lastPursuitSync.get(m.spawnId) !== pursuitKey) {
            this.lastPursuitSync.set(m.spawnId, pursuitKey);
            this.onEnemyPursuitChange?.(m.spawnId, m.enemyId, true, inAttackRange);
          }

          if (distToPlayer > attackRange) {
            // Close the distance to weapon range before attacking, following
            // NavGrid A* waypoints. Repatch toward the player every ~0.5s so the
            // chase tracks a moving target around the world instead of spinning.
            const chaseSpeed = chaseSpeedFor(m.speed);
            m.navRepath -= dt;
            if (
              m.navRepath <= 0 ||
              !m.navPath ||
              m.navPathIdx >= (m.navPath?.length ?? 0)
            ) {
              m.navRepath = 0.5;
              const target = this.navGrid!.snapToWalkable(playerPos.x, playerPos.z);
              if (target) {
                m.navPath = this.navGrid!.findPath(m.curX, m.curZ, target.x, target.z) ?? null;
                m.navPathIdx = 0;
              } else {
                m.navPath = null;
                m.navPathIdx = 0;
              }
            }
            const prevX = m.curX;
            const prevZ = m.curZ;
            if (m.navPath && m.navPathIdx < m.navPath.length) {
              const res = this.advanceAlongPath(
                m.curX, m.curZ, m.navPath, m.navPathIdx, chaseSpeed, dt
              );
              m.curX = res.x;
              m.curZ = res.z;
              m.navPathIdx = res.idx;
            }
            m.rig.root.position.set(m.curX, this.getSurfaceY(m.curX, m.curZ), m.curZ);
            // Face the actual movement direction when advancing, otherwise keep facing the player.
            const moveDx = m.curX - prevX;
            const moveDz = m.curZ - prevZ;
            const moving = Math.hypot(moveDx, moveDz) > 1e-4;
            m.rig.root.rotation.y = rotateYawToward(
              m.rig.root.rotation.y,
              moving ? Math.atan2(moveDx, moveDz) : Math.atan2(dx, dz),
              MONSTER_YAW_TURN_SPEED * dt
            );
            if (moving) {
              m.movePhase += dt * (chaseSpeed * 2.8);
            }
          } else {
            // Reached attack range: face player, stationary attack stance.
            m.rig.root.rotation.y = rotateYawToward(
              m.rig.root.rotation.y,
              Math.atan2(dx, dz),
              MONSTER_YAW_TURN_SPEED * dt
            );
          }
        }
      } else if (m.aiState === 'returning') {
        // Calmly walk back to spawn point without teleporting/snapping
        const dx = m.homeX - m.curX;
        const dz = m.homeZ - m.curZ;
        const distToHome = Math.hypot(dx, dz);

        if (distToHome <= 0.2) {
          m.curX = m.homeX;
          m.curZ = m.homeZ;
          m.rig.root.position.set(m.homeX, this.getSurfaceY(m.homeX, m.homeZ), m.homeZ);
          m.aiState = 'idle';
        } else {
          const returnSpeed = 2.0;
          // Final approach: when close to home, step directly toward it so the
          // monster reaches the spawn point even if its cell is not grid-walkable.
          if (distToHome <= 1.5) {

            // Use a small radius for the final approach so the monster can settle
            // onto its spawn point even when the grid clearance is tight.
            // Snap onto home when close enough.
            m.curX = m.homeX;
            m.curZ = m.homeZ;
            m.rig.root.position.set(m.homeX, this.getSurfaceY(m.homeX, m.homeZ), m.homeZ);
            m.aiState = 'idle';
            m.idleSettleTimer = 2.0;
          } else {
            // Walk home via NavGrid waypoints; repath occasionally in case the
            // route is temporarily blocked.
            m.navRepath -= dt;
            if (
              !m.navPath ||
              m.navRepath <= 0 ||
              m.navPathIdx >= (m.navPath?.length ?? 0)
            ) {
              m.navRepath = 1.0;
              m.navPath = this.findReturnPath(m.curX, m.curZ, m.homeX, m.homeZ);
              m.navPathIdx = 0;
            }
            const prevX = m.curX;
            const prevZ = m.curZ;
            if (m.navPath && m.navPathIdx < m.navPath.length) {
              const res = this.advanceAlongPath(
                m.curX, m.curZ, m.navPath, m.navPathIdx, returnSpeed, dt
              );
              m.curX = res.x;
              m.curZ = res.z;
              m.navPathIdx = res.idx;
            }
            m.rig.root.position.set(m.curX, this.getSurfaceY(m.curX, m.curZ), m.curZ);
            const moveDx = m.curX - prevX;
            const moveDz = m.curZ - prevZ;
            const moving = Math.hypot(moveDx, moveDz) > 1e-4;
            m.rig.root.rotation.y = rotateYawToward(
              m.rig.root.rotation.y,
              moving ? Math.atan2(moveDx, moveDz) : Math.atan2(dx, dz),
              MONSTER_YAW_TURN_SPEED * dt
            );
            if (moving) {
              m.movePhase += dt * (returnSpeed * 2.5);
            }
          }
        }
      } else {
        // Proximity aggro ONLY for explicitly aggressive enemies during active gameplay
        const enemyDef = getEnemyDef(m.enemyId);
        if (
          this.focusMode === 'gameplay' &&
          enemyDef?.aggressive === true &&
          this.playerCombatLevel <= enemyDef.combatLevel * 2
        ) {
          const distToPlayer = Math.hypot(
            this.playerGroup.position.x - m.curX,
            this.playerGroup.position.z - m.curZ
          );
          if (distToPlayer <= (enemyDef.aggroRadius ?? 3.5)) {
            m.aiState = 'chasing';
            this.lastPursuitSync.set(m.spawnId, `true:${distToPlayer <= 1.9}`);
            this.onEnemyPursuitChange?.(m.spawnId, m.enemyId, true, distToPlayer <= 1.9);
          }
        }
        // Ambient idle wander via NavGrid waypoints: pick a random walkable
        // tile near home and follow the route; pick a new tile when done.
        m.idleSettleTimer = Math.max(0, m.idleSettleTimer - dt);
        if (m.idleSettleTimer > 0) {
          // Stay settled at home briefly after returning; don't wander yet.
          m.navPath = null;
          m.navPathIdx = 0;
          m.rig.root.position.set(m.curX, this.getSurfaceY(m.curX, m.curZ), m.curZ);
        } else if (!m.navPath || m.navPathIdx >= (m.navPath?.length ?? 0)) {
          const target = pickWanderTarget(
            this.navGrid!,
            m.homeX,
            m.homeZ,
            m.radius,
            m.rig.root.rotation.y
          );
          m.navPath = target
            ? this.navGrid!.findPath(m.curX, m.curZ, target.x, target.z) ?? null
            : null;
          m.navPathIdx = 0;
        }
        const prevX = m.curX;
        const prevZ = m.curZ;
        if (m.navPath && m.navPathIdx < m.navPath.length) {
          const res = this.advanceAlongPath(
            m.curX, m.curZ, m.navPath, m.navPathIdx, m.speed, dt
          );
          m.curX = res.x;
          m.curZ = res.z;
          m.navPathIdx = res.idx;
        }
        m.rig.root.position.set(m.curX, this.getSurfaceY(m.curX, m.curZ), m.curZ);
        const dest =
          m.navPath && m.navPathIdx < m.navPath.length
            ? m.navPath[m.navPathIdx]
            : Math.hypot(m.curX - m.homeX, m.curZ - m.homeZ) > 0.01
              ? { x: m.homeX, z: m.homeZ }
              : this.targetedSpawnId === m.spawnId
                ? { x: this.playerGroup.position.x, z: this.playerGroup.position.z }
                : null;
        const desiredYaw = dest
          ? Math.atan2(dest.x - m.curX, dest.z - m.curZ)
          : m.rig.root.rotation.y;
        m.rig.root.rotation.y = rotateYawToward(
          m.rig.root.rotation.y,
          desiredYaw,
          MONSTER_YAW_TURN_SPEED * dt
        );
        if (Math.hypot(m.curX - prevX, m.curZ - prevZ) > 1e-4) {
          m.movePhase += dt * (m.speed * 7.5);
        }
      }

      const chaseDist = Math.hypot(
        this.playerGroup.position.x - m.curX,
        this.playerGroup.position.y - m.rig.root.position.y,
        this.playerGroup.position.z - m.curZ
      );
      const chaseDef = getEnemyDef(m.enemyId);
      const chaseRanged =
        chaseDef?.attackCategory === 'ranged' || chaseDef?.attackCategory === 'magic';
      const chaseRange = chaseRanged ? ENEMY_RANGED_RANGE_TILES : ENEMY_MELEE_RANGE_TILES;

      const isMoving =
        m.aiState === 'returning' ||
        (m.aiState === 'chasing' && chaseDist > chaseRange) ||
        m.aiState === 'idle';

      animateSculptedMonster(m.rig, {
        time: this.animTime,
        isMoving,
        movePhase: m.movePhase,
        attackPulse: m.attackPulse,
        isDead: m.isDead
      });

      if (isMyTarget && !m.isDead && this.targetRing.visible) {
        this.targetRing.position.set(m.curX, getTerrainHeight(m.curX, m.curZ) + 0.05, m.curZ);
        this.targetRing.rotation.y += dt * 1.1;
      }

      m.lastX = m.curX;
      m.lastZ = m.curZ;
    }

    // Keep every contact shadow synced to its owner's X/Z and ground height.
    this.contactShadows.update();

    // Update Overhead Hover/Target Monster Tag Sprite
    this.updateOverheadMonsterTag();

    // Destination ring pulse
    if (this.destRing.visible) {
      this.destRingTimer += dt;
      const ringScale = Math.min(1.0, 0.2 + this.destRingTimer * 3.2);
      this.destRing.scale.set(ringScale, ringScale, ringScale);
      this.destRing.rotation.z += dt * 2.5;
      const fade = Math.max(0, 0.9 - this.destRingTimer * 0.65);
      (this.destRing.material as THREE.MeshBasicMaterial).opacity = fade;
      if (this.destRingTimer >= 1.4 && !this.isPlayerWalking) {
        this.destRing.visible = false;
      }
    }

    // Loot bob & shimmer
    for (const vis of this.lootVisuals.values()) {
      vis.mesh.position.y =
        getTerrainHeight(vis.x, vis.z) + Math.sin(this.animTime * 2.6 + vis.bobPhase) * 0.035;
      vis.mesh.rotation.y += dt * 0.9;
    }

    // Smooth damped spherical camera follow & zoom-aware ground clearance
    const orbitDamp = 1 - Math.exp(-dt * 9.5);
    let yawDiff = this.targetYaw - this.orbitYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.orbitYaw += yawDiff * orbitDamp;
    const inCellar = this.isPlayerInCellar();
    this.orbitPitch += (this.targetPitch - this.orbitPitch) * orbitDamp;
    if (inCellar) {
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch,
        CELLAR_MIN_CAMERA_PITCH,
        CELLAR_MAX_CAMERA_PITCH
      );
    }
    const minCamDist = inCellar ? CELLAR_MIN_CAMERA_DISTANCE : MIN_CAMERA_DISTANCE;
    const maxCamDist = inCellar ? CELLAR_MAX_CAMERA_DISTANCE : MAX_CAMERA_DISTANCE;
    this.orbitDistance = Math.max(
      minCamDist,
      Math.min(
        maxCamDist,
        this.orbitDistance + (this.targetDistance - this.orbitDistance) * orbitDamp
      )
    );

    const desiredCenter = this.computeDesiredLookAt(this.orbitDistance);
    const lookDamp = 1 - Math.exp(-dt * 8.0);
    this.targetLookAt.lerp(desiredCenter, lookDamp);
    this.currentLookAt.lerp(this.targetLookAt, 1 - Math.exp(-dt * 9.2));

    const desiredCamPos = this.computeSafeCameraPos(
      this.currentLookAt,
      this.orbitYaw,
      this.orbitPitch,
      this.orbitDistance
    );
    this.camera.position.lerp(desiredCamPos, 1 - Math.exp(-dt * 11.0));
    this.camera.lookAt(this.currentLookAt);
    this.syncCellarCeilingCulling();

    // Camera occlusion: hide only individual tagged occludable prop/canopy
    // sub-meshes that block the camera->player sightline; restore every frame.
    // Keeps camera near/far and shadow frustum sane so nothing blacks out.
    this.updateCameraOcclusion();
    this.sanitizeCameraPlanes();

    // Warm flickering lights, layered hearth flame tongues, torches & glow halos
    const hearthFlicker = 0.88 + Math.sin(this.animTime * 10.5) * 0.12;
    this.hearthLight.intensity = 3.8 * hearthFlicker;
    for (let i = 0; i < this.hearthFlames.length; i++) {
      const t = this.hearthFlames[i];
      const baseH = i === 0 ? 2.57 : i === 1 ? 2.82 : 2.89;
      t.scale.x = 0.76 + Math.sin(this.animTime * (10 + i * 2) + i) * 0.1;
      t.scale.y = baseH * (0.86 + Math.sin(this.animTime * (12 + i * 2.5) + i * 1.4) * 0.18);
      t.scale.z = 0.76 + Math.cos(this.animTime * (9 + i * 2) + i) * 0.1;
    }

    this.gateTorchLight.intensity = 3.4 * (0.85 + Math.sin(this.animTime * 11.2 + 1.3) * 0.15);
    for (let i = 0; i < this.sideTorchLights.length; i++) {
      this.sideTorchLights[i].intensity = 1.8 * (0.86 + Math.sin(this.animTime * 9.5 + i * 1.9) * 0.14);
    }
    for (let i = 0; i < this.torchFlames.length; i++) {
      this.torchFlames[i].scale.y = 0.88 + Math.sin(this.animTime * 14 + i * 2) * 0.18;
      this.torchFlames[i].rotation.y += dt * 1.4;
    }
    const isCloseupFocus = this.focusMode === 'npc_dialogue' || this.focusMode === 'character_creation';
    const isNearCloseSightline = (pt: THREE.Vector3, maxPerpDist: number): boolean => {
      const camDist = pt.distanceTo(this.camera.position);
      if (camDist < 2.9) return true;
      if (!isCloseupFocus) return false;
      const abX = this.currentLookAt.x - this.camera.position.x;
      const abZ = this.currentLookAt.z - this.camera.position.z;
      const lenSq = abX * abX + abZ * abZ;
      if (lenSq < 0.001) return false;
      const t = ((pt.x - this.camera.position.x) * abX + (pt.z - this.camera.position.z) * abZ) / lenSq;
      if (t <= 0.05 || t >= 0.98) return false;
      const projX = this.camera.position.x + abX * t;
      const projZ = this.camera.position.z + abZ * t;
      return Math.hypot(pt.x - projX, pt.z - projZ) < maxPerpDist;
    };

    for (let i = 0; i < this.lanternGroups.length; i++) {
      const lg = this.lanternGroups[i];
      const lp = this.lanternPositions[i];
      lg.visible = lp ? !isNearCloseSightline(lp, 1.05) : true;
    }

    for (const h of this.glowHalos) {
      const hideHalo = isNearCloseSightline(h.sprite.position, 1.25);
      h.sprite.visible = !hideHalo;
      if (!hideHalo) {
        const pulse = 0.92 + Math.sin(this.animTime * 6.5 + h.phase) * 0.09;
        h.sprite.scale.set(h.baseScale * pulse, h.baseScale * pulse, 1);
      }
    }

    this.forgeLight.intensity = 3.6 * (0.9 + Math.cos(this.animTime * 8.2) * 0.1);
    this.guildWindowLight.intensity = 2.5 + Math.sin(this.animTime * 3.1) * 0.15;
    this.dockLanternLight.intensity = 2.8 + Math.sin(this.animTime * 4.5) * 0.18;

    if (this.crystalMesh) {
      this.crystalMesh.rotation.y += dt * 1.25;
      this.crystalMesh.position.y = 1.75 + Math.sin(this.animTime * 2.2) * 0.16;
      this.shrineCrystalLight.intensity = 2.7 + Math.sin(this.animTime * 3.0) * 0.45;
    }
    if (this.shrineAuraRing) {
      const auraS = 0.92 + Math.sin(this.animTime * 2.4) * 0.1;
      this.shrineAuraRing.scale.set(auraS, auraS, 1);
      (this.shrineAuraRing.material as THREE.MeshBasicMaterial).opacity =
        0.44 + Math.sin(this.animTime * 2.4) * 0.2;
    }

    for (let i = 0; i < this.rippleRings.length; i++) {
      const phase = (this.animTime * 0.75 + i * 0.35) % 1;
      const rScale = 0.55 + phase * 1.35;
      this.rippleRings[i].scale.set(rScale, rScale, 1);
      (this.rippleRings[i].material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.75;
    }

    for (let i = 0; i < this.questMarkers.length; i++) {
      const qm = this.questMarkers[i];
      if (!qm.marker.visible) continue;
      qm.marker.rotation.y += dt * 1.9;
      qm.marker.position.y = qm.baseY + Math.sin(this.animTime * 3.4 + i) * 0.11;
    }


    if (this.pendingProjectiles.length > 0) {
      const remainingPending: PendingProjectile[] = [];
      for (const pending of this.pendingProjectiles) {
        pending.elapsed += dt;
        if (pending.elapsed >= pending.delay) {
          const liveTarget = pending.targetSpawnId
            ? this.monsterMap.get(pending.targetSpawnId)
            : undefined;
          const endPos =
            liveTarget && !liveTarget.isDead ? liveTarget.rig.root.position : pending.end;
          this.spawnProjectile(pending.kind, this.playerGroup.position, endPos, pending.element);
        } else {
          remainingPending.push(pending);
        }
      }
      this.pendingProjectiles = remainingPending;
    }

    const activeProj: ProjectileAnim[] = [];
    const projDir = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    for (const proj of this.projectiles) {
      proj.elapsed += dt;
      const t = proj.elapsed / proj.duration;
      if (t >= 1) {
        if (proj.kind === 'spell' && proj.element) {
          const burst = createSpellImpactBurst(proj.element, proj.end);
          this.scene.add(burst.group);
          this.spellBursts.push(burst);
        }
        this.scene.remove(proj.mesh);
        disposeMeshTreeSafe(proj.mesh);
        if (proj.magicTrail) {
          this.scene.remove(proj.magicTrail.group);
          proj.magicTrail.dispose();
        }
        continue;
      }
      const pos = new THREE.Vector3().lerpVectors(proj.start, proj.end, t);
      pos.y += Math.sin(t * Math.PI) * proj.arcHeight;
      projDir.subVectors(pos, proj.mesh.position);
      if (projDir.lengthSq() > 1e-6) {
        lookTarget.copy(pos).add(projDir);
        proj.mesh.lookAt(lookTarget);
      }
      if (proj.kind === 'spell' && proj.element) {
        const spin = SPELL_ELEMENT_PALETTES[proj.element].spinSpeed * dt;
        for (const child of proj.mesh.children) {
          if (child.userData.spinAxis === 'z') child.rotation.z += spin;
          else if (child.userData.spinAxis === 'y') child.rotation.y += spin;
        }
      }
      if (proj.magicTrail) {
        proj.magicTrail.update(dt, pos, projDir);
      }
      proj.mesh.position.copy(pos);
      activeProj.push(proj);
    }
    this.projectiles = activeProj;

    const activeSlashArcs: SlashArcEffect[] = [];
    for (const arc of this.slashArcs) {
      if (arc.update(dt)) {
        activeSlashArcs.push(arc);
      } else {
        this.scene.remove(arc.mesh);
        arc.dispose();
      }
    }
    this.slashArcs = activeSlashArcs;

    const activeBursts: SpellImpactBurst[] = [];
    for (const burst of this.spellBursts) {
      if (burst.update(dt)) {
        activeBursts.push(burst);
      } else {
        this.scene.remove(burst.group);
        burst.dispose();
      }
    }
    this.spellBursts = activeBursts;

    // Guard against NaN/Infinity camera state (e.g. from a bad restored save
    // or terrain query) which would otherwise produce blank frames.
    if (!this.isCameraFinite()) {
      console.warn('[SceneShell] Non-finite camera state detected; snapping camera to safe position.');
      this.snapCameraImmediate();
    }

    // Render directly by default (bypasses the composer), or through the
    // composer when the debug toggle re-enables post-processing.
    if (this.forceDirectRenderer || !this.composer) {
      if (this.renderer) {
        try {
          this.renderer.render(this.scene, this.camera);
        } catch (err) {
          console.error('[SceneShell] renderer.render failed:', err);
        }
      }
    } else if (this.composer) {
      try {
        this.composer.render();
      } catch (err) {
        console.error('[SceneShell] composer.render failed, falling back to renderer:', err);
        this.composer = null;
        if (this.renderer) {
          try {
            this.renderer.render(this.scene, this.camera);
          } catch (err2) {
            console.error('[SceneShell] renderer.render failed:', err2);
          }
        }
      }
    }
  }

  /**
   * Route home for a monster that is returning after losing aggro.
   *
   * A* paths begin at the centre of the creature's current NavGrid cell. When
   * the creature sits off-centre (e.g. placed by a test or a collision response)
   * that first node can be a fraction of a tile *away* from home, which makes the
   * first step of a return look like it is heading the wrong way. In that case
   * start the route at the creature's actual position and skip the cell centre.
   */
  private findReturnPath(
    curX: number,
    curZ: number,
    homeX: number,
    homeZ: number
  ): NavWaypoint[] | null {
    const path = this.navGrid?.findPath(curX, curZ, homeX, homeZ);
    if (!path || path.length === 0) return null;
    if (path.length === 1) return path;
    const currentDist = Math.hypot(curX - homeX, curZ - homeZ);
    const firstDist = Math.hypot(path[0].x - homeX, path[0].z - homeZ);
    if (firstDist <= currentDist + 1e-6) return path;
    // The first node is the off-centre cell snap; start straight at the next
    // waypoint (adjacent to the current cell, so the segment stays on ground).
    return path.slice(1);
  }

  /**
   * Advance one frame along a NavGrid waypoint path, sliding the actor along
   * the current segment via WorldCollision so it never tunnels through a
   * collider. Returns the new position plus the next waypoint index; when the
   * actor reaches the current waypoint it snaps onto it and advances.
   */
  private advanceAlongPath(
    curX: number,
    curZ: number,
    path: NavWaypoint[],
    idx: number,
    speed: number,
    dt: number
  ): { x: number; z: number; idx: number } {
    if (idx >= path.length) return { x: curX, z: curZ, idx };
    const wp = path[idx];
    const dx = wp.x - curX;
    const dz = wp.z - curZ;
    const dist = Math.hypot(dx, dz);
    // Close enough to the waypoint: snap onto it and advance to the next.
    if (dist <= 0.15) {
      const next = idx + 1;
      return next >= path.length
        ? { x: wp.x, z: wp.z, idx: next }
        : { x: wp.x, z: wp.z, idx: next };
    }
    const step = Math.min(dist, speed * dt);
    const res = this.worldCollision.resolveMovement(
      curX, curZ, curX + (dx / dist) * step, curZ + (dz / dist) * step, ACTOR_RADIUS
    );
    return { x: res.x, z: res.z, idx };
  }

  public resize(): void {
    const width = this.container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = this.container.clientHeight || DEFAULT_STAGE_HEIGHT;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const pr = getRecommendedPixelRatio();
    if (this.renderer) {
      try {
        // Cap DPR at 1.5 on touch/mobile devices and 2 on desktop for smooth 60 FPS.
        this.renderer.setPixelRatio(pr);
        this.renderer.setSize(width, height, false);
      } catch {
        // Ignore renderer resize errors in mock/context-lost environments
      }
    }
    if (this.composer) {
      try {
        if (typeof this.composer.setPixelRatio === 'function') {
          this.composer.setPixelRatio(pr);
        }
        this.composer.setSize(width, height);
      } catch {
        // Ignore composer resize error in mock context
      }
    }
    if (this.bloomPass) {
      const bloomRes = this.getBloomResolution(width, height);
      this.bloomPass.setSize(bloomRes.x, bloomRes.y);
    }
  }

  private recreateRenderer(): void {
    if (!this.hasWebGL) return;
    const container = this.container;
    const old = this.renderer;
    const width = Math.max(1, container.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, container.clientHeight || window.innerHeight || 1);
    try {
      old?.domElement?.remove();
      old?.dispose?.();
    } catch {
      /* noop */
    }
    this.renderer = null;
    this.composer = null;
    this.bloomPass = null;
    try {
      const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
      r.setPixelRatio(getRecommendedPixelRatio());
      r.setSize(width, height, false);
      try {
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 0.95;
        r.shadowMap.enabled = true;
        const rev = Number.parseInt(THREE.REVISION, 10) || 174;
        r.shadowMap.type = rev >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      } catch {
        /* noop */
      }
      this.renderer = r;
      this.initPostProcessing(width, height);
      r.domElement.className = 'scene-canvas';
      r.domElement.style.cursor = 'grab';
      r.domElement.style.position = 'absolute';
      r.domElement.style.inset = '0';
      r.domElement.style.zIndex = '0';
      container.appendChild(r.domElement);
      this.bindPointerEvents(r.domElement);
      this.contextLost = false;
      this.webglContextLost = false;
      // rebind tracked context listeners so dispose() removes them cleanly
      if (this.onContextLost) {
        r.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
      }
      if (this.onContextRestored) {
        r.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
      }
    } catch (err) {
      console.error('[SceneShell] recreateRenderer failed:', err);
      this.renderer = null;
    }
  }

  public dispose(): void {
    if (this.windowResizeHandler && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.windowResizeHandler);
      window.removeEventListener('orientationchange', this.windowResizeHandler);
      this.windowResizeHandler = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.pageshowHandler && typeof window !== 'undefined') {
      window.removeEventListener('pageshow', this.pageshowHandler);
      this.pageshowHandler = null;
    }
    if (this.focusHandler && typeof window !== 'undefined') {
      window.removeEventListener('focus', this.focusHandler);
      this.focusHandler = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.hitsplatMgr.dispose();
    this.waterMesh?.disposeWater();
    if (this.oceanWaterMesh !== this.riverWaterMesh) {
      this.oceanWaterMesh?.disposeWater();
      this.riverWaterMesh?.disposeWater();
    } else {
      this.oceanWaterMesh?.disposeWater();
    }
    this.eastHarborWaterMesh?.disposeWater();
    this.fountainWaterMesh?.disposeWater();
    this.dawnportFountainWaterMesh?.disposeWater();
    this.textures.dispose();
    this.contactShadows.dispose();
    this.particleTexture?.dispose();
    this.particleTexture = null;
    if (this.tagSprite) {
      this.scene.remove(this.tagSprite);
      this.tagSprite.material.dispose();
      this.tagTexture?.dispose();
      this.tagSprite = null;
    }
    for (const mesh of [this.grassMesh, this.wildflowerMesh, this.fernMesh, this.grassClusterMesh]) {
      if (mesh) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    }
    this.grassMesh = null;
    this.wildflowerMesh = null;
    this.fernMesh = null;
    this.grassClusterMesh = null;
    for (const skirt of this.aoSkirtMeshes) {
      this.scene.remove(skirt);
      skirt.geometry.dispose();
      (skirt.material as THREE.Material).dispose();
    }
    this.aoSkirtMeshes = [];
    for (const fb of this.splatFallbackTextures) {
      fb.dispose();
    }
    this.splatFallbackTextures = [];
    for (const vis of this.lootVisuals.values()) {
      this.scene.remove(vis.mesh);
    }
    this.lootVisuals.clear();
    for (const proj of this.projectiles) {
      this.scene.remove(proj.mesh);
      disposeMeshTreeSafe(proj.mesh);
      if (proj.magicTrail) {
        this.scene.remove(proj.magicTrail.group);
        proj.magicTrail.dispose();
      }
    }
    this.projectiles = [];
    for (const arc of this.slashArcs) {
      this.scene.remove(arc.mesh);
      arc.dispose();
    }
    this.slashArcs = [];
    this.pendingProjectiles = [];
    if (this.castRuneRing) {
      this.scene.remove(this.castRuneRing);
      disposeMeshTreeSafe(this.castRuneRing);
      this.castRuneRing = null;
    }
    for (const burst of this.spellBursts) {
      this.scene.remove(burst.group);
      burst.dispose();
    }
    this.spellBursts = [];
    if (this.lawnWildflowerMesh) {
      this.scene.remove(this.lawnWildflowerMesh);
      disposeObject3D(this.lawnWildflowerMesh);
      this.lawnWildflowerMesh = null;
    }
    for (const prop of this.phase4Props) {
      this.scene.remove(prop);
      disposeObject3D(prop);
    }
    this.phase4Props = [];
    if (this.worldEdgeMountains) {
      this.scene.remove(this.worldEdgeMountains);
      disposeObject3D(this.worldEdgeMountains, false);
      this.worldEdgeMountains = null;
    }
    if (this.dawnportLighthouseGroup) {
      this.scene.remove(this.dawnportLighthouseGroup);
      disposeObject3D(this.dawnportLighthouseGroup, false);
      this.dawnportLighthouseGroup = null;
    }
    this.dawnportLighthouseBeacon = null;
    this.dawnportLighthouseBeamMats = [];
    this.harborBobVessels = [];
    this.oakhavenCellar?.dispose();
    this.oakhavenCellar = null;
    this.disposeComposer();
    if (this.renderer) {
      if (this.onContextLost) {
        this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost, false);
        this.onContextLost = null;
      }
      if (this.onContextRestored) {
        this.renderer.domElement.removeEventListener(
          'webglcontextrestored',
          this.onContextRestored,
          false
        );
        this.onContextRestored = null;
      }
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallbackEl?.remove();
    this.fallbackEl = null;

    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    if (this.onDocPointerDown && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onDocPointerDown, true);
      this.onDocPointerDown = null;
    }
    if (this.contextMenuEl) {
      this.contextMenuEl.remove();
      this.contextMenuEl = null;
    }
  }
}

function wzPhase(z: number): number {
  return z * 0.43;
}

export const SCENE_QUEST_IDS = QUESTS_DATA.map((q) => q.id);
