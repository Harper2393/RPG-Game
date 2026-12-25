import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { soundEffects } from '../audio/SoundEffects';
import { getEnemyDef } from '../data/enemiesData';
import { QUESTS_DATA } from '../data/questsData';
import { getCraftingRecipeDef, getGatheringNodeDef } from '../data/skillsData';
import { getItemDef } from '../engine/items';
import { CombatStyle, GameEvent, GameState, GroundLootItem } from '../engine/types';
import { calculateCombatLevel } from '../engine/xp';
import {
  ArticulatedMonsterRig,
  ArticulatedNpcRig,
  ArticulatedPlayerRig,
  animateMonster,
  animateNpc,
  animatePlayer,
  applyPlayerAppearance,
  createArticulatedMonster,
  createArticulatedNpc,
  createArticulatedPlayer
} from './ActorModels';
import { HitsplatManager } from './HitsplatManager';
import { ProceduralTextureLibrary, createProceduralTextures } from './ProceduralTextures';
import { TWILIGHT_SUN_DIR, applyTwilightShader } from './TwilightShader';
import { WaterMesh, createWaterMesh } from './WaterShader';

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
export type CameraFocusMode = 'gameplay' | 'character_creation' | 'npc_dialogue';

export const WORLD_MIN_X = -64;
export const WORLD_MAX_X = 64;
export const WORLD_MIN_Z = -64;
export const WORLD_MAX_Z = 64;

const FOG_COLOR_HEX = '#382733';
const FOG_DENSITY = 0.0095;
const POND_CENTER_X = -6.2;
const POND_CENTER_Z = 4.4;
const NORTH_WALL_Z = -8.6;
const GATE_ARCH_HALF_W = 2.8;
const SOUTH_WALL_Z = 10.6;
const SOUTH_ARCH_HALF_W = 3.6;
const RUN_SPEED = 6.0;
const WALK_SPEED = 3.3;
const SUN_DIR = TWILIGHT_SUN_DIR;
const MOON_DIR = new THREE.Vector3(-0.36, 0.24, -0.9).normalize();

export interface SceneInteraction {
  type:
    | 'gathering'
    | 'combat'
    | 'cooking'
    | 'smithing'
    | 'crafting'
    | 'npc'
    | 'shop'
    | 'loot'
    | 'move';
  id?: string;
  name?: string;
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
  return 1.55;
}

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

/**
 * Returns true if (x, z) lies on the walkable wooden boardwalk piers / docks
 * extending over the Saltmere Cove ocean in the South Zone.
 */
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
 * Covers the full 128x128 explorable world (x, z ∈ [-64, +64]):
 *  - Center (x ∈ [-16, 16], z ∈ [-10, 10]): Oakhaven Keep
 *  - South (z ∈ [+14, +62]): Saltmere Cove sunlit beach & shallow ocean
 *  - North (z ∈ [-62, -14]): Whisperwood & Ironcrag Ridge
 */
export function getTerrainHeight(x: number, z: number): number {
  let y = 0;

  // 1. Central Oakhaven Keep sunken pond basin centered at (-6.2, 4.4)
  const pd = Math.hypot((x - POND_CENTER_X) / 3.9, (z - POND_CENTER_Z) / 2.85);
  if (pd < 1.28) {
    const basin = 1 - smoothstep(0.45, 1.22, pd);
    y -= basin * 0.46;
  }

  // 2. Central courtyard Whisperwood knoll (west, behind pond)
  const groveDist = Math.hypot((x + 6.9) / 4.2, (z + 2.2) / 3.2);
  if (groveDist < 1.15) {
    y += (1 - smoothstep(0.2, 1.15, groveDist)) * 0.34;
  }

  // 3. Central courtyard Oakhaven Quarry stepped rocky terrace (east)
  const quarryDist = Math.hypot((x - 7.1) / 4.2, (z + 3.0) / 3.4);
  if (quarryDist < 1.2) {
    const raw = (1 - smoothstep(0.2, 1.2, quarryDist)) * 0.52;
    const terrace = Math.floor(raw * 3.5) / 3.5;
    y += raw * 0.55 + terrace * 0.45;
  }

  // 4. Keep central cobbled plaza and radial stone walkways level
  const plazaDist = Math.hypot(x, z);
  const onPlaza = 1 - smoothstep(2.4, 3.8, plazaDist);
  const onNSPath = (1 - smoothstep(1.2, 2.5, Math.abs(x))) * (z < 33 && z > -60 ? 1 : 0);
  const onEWPath = (1 - smoothstep(0.95, 1.75, Math.abs(z - 0.5))) * (Math.abs(x) < 4.6 ? 1 : 0);
  const flatten = Math.max(onPlaza, onNSPath * 0.85, onEWPath * 0.75);
  y *= 1 - flatten * 0.92;

  // Keep Guildhall footprint smooth so plinth sits cleanly
  const guildDist = Math.hypot((x + 8.4) / 2.8, (z + 5.4) / 2.2);
  if (guildDist < 1.25 && pd > 1.25) {
    const gf = 1 - smoothstep(0.65, 1.25, guildDist);
    y = y * (1 - gf) + 0.14 * gf;
  }

  // 5. South Zone: Saltmere Cove sandy beach sloping into ocean bay (z > 16)
  if (z > 16) {
    const beachSlope = smoothstep(16, 35, z);
    const waveShape = Math.sin(x * 0.11) * 0.12 + Math.cos(x * 0.055) * 0.08;
    const coveCurve = Math.abs(x) > 22 ? smoothstep(22, 48, Math.abs(x)) * 0.85 : 0;
    y -= beachSlope * (0.28 + waveShape) - coveCurve;
    if (z > 33.5) {
      const seaDrop = smoothstep(33.5, 48, z);
      y -= seaDrop * 1.15;
    }
    // Warm sunlit coastal headlands far east/west
    if (Math.abs(x) > 36 && z > 20) {
      const headland = smoothstep(36, 56, Math.abs(x)) * smoothstep(20, 40, z);
      y += headland * (2.6 + 0.7 * Math.sin(z * 0.14));
    }
  }

  // 6. North Zone: Whisperwood rolling hills & Ironcrag Ridge outcrops (z < -13)
  if (z < -13) {
    const northFactor = smoothstep(-13, -24, z);
    const rolling =
      (Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.45 +
        Math.sin(x * 0.07 + z * 0.09) * 0.5 +
        0.25) *
      northFactor;
    // Keep winding forest road smooth through the center
    const roadCenter = Math.sin((z + 12) * 0.09) * 3.0;
    const onNorthRoad = 1 - smoothstep(1.8, 4.2, Math.abs(x - roadCenter));
    y += rolling * (1 - onNorthRoad * 0.82);

    // Ironcrag Ridge elevated mining terraces far north & east/west flanks
    const ridgeMask =
      smoothstep(-32, -52, z) * smoothstep(8, 22, Math.abs(x)) * (1 - onNorthRoad * 0.6);
    if (ridgeMask > 0.01) {
      const rawRidge = ridgeMask * (1.8 + 0.55 * Math.sin(x * 0.21 + z * 0.17));
      const stepped = Math.floor(rawRidge * 2.5) / 2.5;
      y += rawRidge * 0.6 + stepped * 0.4;
    }
  }

  // 7. Encircling outer horizon ridges rising outside the 128x128 explorable world (|x|, |z| > 61)
  const edgeX = Math.max(0, Math.abs(x) - 61);
  const edgeZ = Math.max(0, Math.abs(z) - 61);
  const edge = Math.hypot(edgeX, edgeZ);
  if (edge > 0) {
    const ramp = smoothstep(0, 12, edge);
    const ridge =
      0.72 +
      0.28 * Math.sin(x * 0.18 + z * 0.13) +
      0.18 * Math.cos(x * 0.31 - z * 0.25);
    // Keep south ocean open toward horizon
    const southOpen = z > 58 ? 0.08 : 1.0;
    y += ramp * (4.5 + ridge * 5.2) * southOpen;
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

    // Warm sunset bloom & crepuscular god-rays radiating from setting sun
    float sunAlign = max(0.0, dot(dir, normalize(uSunDir)));
    float sunsetGlow = pow(1.0 - h, 2.2) * pow(sunAlign, 1.8);
    col += uHorizonGoldColor * sunsetGlow * 0.85;
    float sunDisc = smoothstep(0.9962, 0.9982, sunAlign) * smoothstep(0.0, 0.05, h);
    col += vec3(1.0, 0.86, 0.58) * sunDisc * 1.25;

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

    gl_FragColor = vec4(col, 1.0);
  }
`;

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

interface WorldMonsterSpawnDef {
  spawnId: string;
  enemyId: string;
  x: number;
  z: number;
  radius: number;
  speed: number;
  phase: number;
}

const MONSTER_SPAWNS: readonly WorldMonsterSpawnDef[] = [
  { spawnId: 'rat_1', enemyId: 'field_rat', x: 2.8, z: -1.1, radius: 0.45, speed: 0.95, phase: 0.4 },
  { spawnId: 'rat_2', enemyId: 'field_rat', x: 2.1, z: 3.0, radius: 0.5, speed: 0.85, phase: 2.0 },
  { spawnId: 'goblin_1', enemyId: 'goblin_raider', x: 3.2, z: -5.4, radius: 0.7, speed: 0.7, phase: 1.1 },
  { spawnId: 'goblin_2', enemyId: 'goblin_raider', x: -1.8, z: -10.6, radius: 0.85, speed: 0.65, phase: 3.2 },
  { spawnId: 'wolf_1', enemyId: 'dire_wolf', x: -9.0, z: -2.0, radius: 0.8, speed: 0.9, phase: 0.8 },
  { spawnId: 'skeleton_1', enemyId: 'skeleton_archer', x: 4.8, z: -10.4, radius: 0.75, speed: 0.55, phase: 2.6 },
  { spawnId: 'bandit_1', enemyId: 'highway_bandit', x: 9.6, z: 2.2, radius: 0.7, speed: 0.68, phase: 4.0 },
  { spawnId: 'cultist_1', enemyId: 'dark_cultist', x: -8.8, z: 9.2, radius: 0.65, speed: 0.5, phase: 1.7 },
  { spawnId: 'wraith_1', enemyId: 'frost_wraith', x: 13.4, z: 8.8, radius: 0.72, speed: 0.6, phase: 5.1 },
  // North Zone: Whisperwood & Ironcrag Ridge
  { spawnId: 'north_wolf_1', enemyId: 'dire_wolf', x: -9.5, z: -22.0, radius: 1.1, speed: 0.92, phase: 0.5 },
  { spawnId: 'north_wolf_2', enemyId: 'dire_wolf', x: 8.5, z: -27.5, radius: 1.2, speed: 0.88, phase: 2.3 },
  { spawnId: 'north_skeleton_1', enemyId: 'skeleton_archer', x: -5.5, z: -34.0, radius: 1.0, speed: 0.58, phase: 1.4 },
  { spawnId: 'north_bandit_1', enemyId: 'highway_bandit', x: 6.2, z: -38.5, radius: 1.1, speed: 0.7, phase: 3.1 },
  { spawnId: 'north_cultist_1', enemyId: 'dark_cultist', x: -12.0, z: -44.0, radius: 0.95, speed: 0.52, phase: 4.6 },
  { spawnId: 'north_guard_1', enemyId: 'ironcrag_guard', x: 11.5, z: -48.0, radius: 0.9, speed: 0.62, phase: 0.9 },
  { spawnId: 'north_guard_2', enemyId: 'ironcrag_guard', x: -14.0, z: -53.5, radius: 0.95, speed: 0.6, phase: 2.9 }
];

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

interface ProjectileAnim {
  mesh: THREE.Object3D;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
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

const DEFAULT_IDLE_LOOK = new THREE.Vector3(-0.3, 1.45, -1.2);
const DEFAULT_IDLE_PLAYER_POS = new THREE.Vector3(0.2, 0, 2.2);

export class SceneShell {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly hasWebGL: boolean;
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
  private fallbackEl: HTMLElement | null = null;
  private hitsplatMgr: HitsplatManager;
  private textures: ProceduralTextureLibrary;
  private waterMesh: WaterMesh | null = null;
  private oceanWaterMesh: WaterMesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private sunbeamMeshes: THREE.Mesh[] = [];
  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private windTimeUniform = { value: 0 };

  // Scene entities
  private playerRig!: ArticulatedPlayerRig;
  private playerGroup!: THREE.Group;
  private npcRigs: ArticulatedNpcRig[] = [];
  private monsters: WorldMonsterInstance[] = [];
  private monsterMap = new Map<string, WorldMonsterInstance>();
  private lastPursuitSync = new Map<string, string>();
  private questMarkers: QuestMarkerEntry[] = [];
  private rippleRings: THREE.Mesh[] = [];
  private projectiles: ProjectileAnim[] = [];
  private grassMesh: THREE.InstancedMesh | null = null;
  private lootVisuals = new Map<number, GroundLootVisual>();
  private lastDeadMonsterPos: { x: number; z: number } | null = null;

  // Target & Hover state
  private targetedSpawnId: string | null = null;
  private hoveredSpawnId: string | null = null;
  private currentCombatStyle: CombatStyle = 'accurate';
  private playerCombatLevel = 3;
  private runEnabled = true;
  private playerAttackPulse = 0;
  private lastWasCombatEnemyHp = 0;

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
  private hearthFlames: THREE.Mesh[] = [];
  private torchFlames: THREE.Object3D[] = [];
  private lanternGroups: THREE.Object3D[] = [];
  private lanternPositions: THREE.Vector3[] = [];
  private glowHalos: HaloEntry[] = [];
  private crystalMesh!: THREE.Mesh;
  private shrineAuraRing!: THREE.Mesh;

  // Atmospheric Particles
  private pyrefliesPoints: THREE.Points | null = null;
  private pyreflyBasePos: Float32Array | null = null;
  private pyreflyPhases: Float32Array | null = null;
  private emberPoints: THREE.Points | null = null;
  private emberOrigins: Float32Array | null = null;
  private emberAges: Float32Array | null = null;
  private particleTexture: THREE.CanvasTexture | null = null;

  // Interactive world meshes
  private groundMesh!: THREE.Mesh;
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
  private savedGameplayCamera: { yaw: number; pitch: number; distance: number } | null = null;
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

  // Animation & lifecycle state
  private currentStationKey = 'idle';
  private animTime = 0;
  private lastEventId = 0;
  private resizeObserver: ResizeObserver | null = null;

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

    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.1, 320);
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

    // Lifted cool-twilight hemisphere vs warm golden-hour sunset key & courtyard fill
    const hemi = new THREE.HemisphereLight('#a2bdf5', '#58446f', 1.62);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffd28c', 2.45);
    sun.position.copy(SUN_DIR).multiplyScalar(30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 2.4;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 72;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.024;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight('#7ca4ff', 0.85);
    rimLight.position.set(-16, 12, -10);
    this.scene.add(rimLight);

    // Soft cool courtyard fill illuminating north keep masonry, gatehouse arch & timber
    const courtyardFill = new THREE.DirectionalLight('#8da8e8', 0.95);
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
    this.shrineCrystalLight.position.set(0, 1.85, 6.4);
    this.scene.add(this.shrineCrystalLight);

    this.particleTexture = createSoftParticleTexture();
    this.hitsplatMgr = new HitsplatManager(this.scene);
    this.initOverheadTagSprite();

    this.buildSkyDome();
    this.buildMountainRings();
    this.buildVolumetricSunbeams();
    this.buildWorld();
    this.buildInstancedGrass();
    this.buildParticles();

    // Check WebGL availability
    this.hasWebGL = canCreateWebGLContext();
    if (this.hasWebGL) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(width, height, false);
        try {
          this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
          this.renderer.toneMappingExposure = 1.24;
          this.renderer.shadowMap.enabled = true;
          const rev = Number.parseInt(THREE.REVISION, 10) || 174;
          this.renderer.shadowMap.type =
            rev >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
        } catch {
          // Safe fallback if mock renderer omits properties
        }
        this.initPostProcessing(width, height);
        this.renderer.domElement.className = 'scene-canvas';
        this.renderer.domElement.style.cursor = 'grab';
        this.container.appendChild(this.renderer.domElement);
        this.bindPointerEvents(this.renderer.domElement);
      } catch {
        this.renderer = null;
        this.composer = null;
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

    this.initContextMenu();
  }

  public getDomElement(): HTMLElement {
    return this.renderer ? this.renderer.domElement : (this.fallbackEl ?? this.container);
  }

  private initPostProcessing(width: number, height: number): void {
    if (!this.renderer) return;
    try {
      const composer = new EffectComposer(this.renderer);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
        0.3,
        0.52,
        0.82
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      const vignette = new ShaderPass(VignetteShader);
      if (vignette.uniforms && vignette.uniforms.offset) {
        vignette.uniforms.offset.value = 0.85;
      }
      if (vignette.uniforms && vignette.uniforms.darkness) {
        vignette.uniforms.darkness.value = 0.4;
      }
      composer.addPass(vignette);
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }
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

  private createGothicButtressGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(depth, 0);
    shape.lineTo(depth, height * 0.34);
    shape.lineTo(depth * 0.68, height * 0.44);
    shape.lineTo(depth * 0.62, height * 0.72);
    shape.lineTo(depth * 0.36, height * 0.82);
    shape.lineTo(depth * 0.3, height);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.03,
      bevelThickness: 0.03
    });
    geo.translate(0, 0, -width / 2);
    geo.computeVertexNormals();
    return geo;
  }

  private createGothicArchFacadeGeo(
    totalW: number,
    totalH: number,
    archHalfW: number,
    springY: number,
    apexY: number,
    depth: number
  ): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(-totalW / 2, 0);
    shape.lineTo(totalW / 2, 0);
    shape.lineTo(totalW / 2, totalH);
    shape.lineTo(-totalW / 2, totalH);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-archHalfW, 0);
    hole.lineTo(archHalfW, 0);
    hole.lineTo(archHalfW, springY);
    hole.quadraticCurveTo(archHalfW * 0.88, (springY + apexY) * 0.68, 0, apexY);
    hole.quadraticCurveTo(-archHalfW * 0.88, (springY + apexY) * 0.68, -archHalfW, springY);
    hole.closePath();
    shape.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      curveSegments: 16,
      bevelSize: 0.05,
      bevelThickness: 0.05
    });
    geo.translate(0, 0, -depth / 2);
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
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.14, 0.14),
      new THREE.Vector2(0.085, 0.24),
      new THREE.Vector2(0.068, 0.45)
    ], 14), ironMat);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.072, 1.98, 12), woodMat);
    post.position.y = 1.05;
    post.castShadow = true;

    // Wrought-iron S-scroll bracket arm
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.56, 0),
      new THREE.Vector3(0.14, 1.66, 0),
      new THREE.Vector3(0.12, 1.92, 0),
      new THREE.Vector3(0.28, 2.02, 0),
      new THREE.Vector3(0.38, 1.92, 0)
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 18, 0.022, 8, false), ironMat);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 8), glowMat);
    cage.position.set(0.38, 1.72, 0);
    const capPts = [
      new THREE.Vector2(0.22, 1.88),
      new THREE.Vector2(0.14, 1.96),
      new THREE.Vector2(0.05, 2.06),
      new THREE.Vector2(0.0, 2.13)
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 14), ironMat);
    cap.position.x = 0.38;
    group.add(base, post, arm, cage, cap);
    this.scene.add(group);
    this.lanternGroups.push(group);
    this.lanternPositions.push(new THREE.Vector3(x + 0.38, y + 1.72, z));

    this.addGlowHalo(new THREE.Vector3(x + 0.38, y + 1.72, z), lightColor, 1.55, x * 0.7 + z * 0.5);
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
    const zf = this.getZoomInFactor(distance);
    return {
      minPitch: THREE.MathUtils.lerp(0.16, 0.05, zf),
      maxPitch: THREE.MathUtils.lerp(THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(24), zf)
    };
  }

  private setTargetZoomDistance(newDist: number, autoAdjustPitch = true): void {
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
    const py = getTerrainHeight(px, pz);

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
        const ny = getTerrainHeight(nx, nz);
        return new THREE.Vector3(
          THREE.MathUtils.lerp(px, nx, 0.5),
          THREE.MathUtils.lerp(py, ny, 0.5) + 1.38,
          THREE.MathUtils.lerp(pz, nz, 0.5)
        );
      }
    }

    // Horizon-revealing look target across hero toward Keep, mountains & twilight sky
    const zf = this.getZoomInFactor(distForBlend);
    const lookY = py + THREE.MathUtils.lerp(3.15, 1.42, zf);
    const lateral = this.focusMode === 'gameplay' ? 0.12 * zf : 0;
    const rightX = Math.cos(this.orbitYaw);
    const rightZ = -Math.sin(this.orbitYaw);
    return new THREE.Vector3(px + rightX * lateral, lookY, pz + rightZ * lateral);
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
        npc.root.rotation.y = faceAngle + Math.PI;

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
    const skyGeo = new THREE.SphereGeometry(220, 28, 18);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#141836') },
        uMidColor: { value: new THREE.Color('#3b2854') },
        uHorizonColor: { value: new THREE.Color('#cf714c') },
        uHorizonGoldColor: { value: new THREE.Color('#f5af64') },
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

  private buildMountainRings(): void {
    const makeRing = (
      radius: number,
      baseY: number,
      amp: number,
      mistColorHex: string,
      peakColorHex: string,
      seed: number
    ) => {
      const segs = 72;
      const geo = new THREE.CylinderGeometry(radius, radius + 3.5, 1, segs, 1, true);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      let maxH = baseY + amp;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ang = Math.atan2(z, x);
        if (y > 0) {
          const ridge =
            0.55 +
            0.28 * Math.sin(ang * 5 + seed) +
            0.2 * Math.cos(ang * 11 - seed * 1.4) +
            0.14 * Math.sin(ang * 17 + seed * 0.7) +
            0.08 * Math.cos(ang * 23 + seed * 1.9);
          const dip = Math.sin(ang + 1.8) > 0.72 ? 0.68 : 1.0;
          const h = baseY + ridge * amp * dip;
          pos.setY(i, h);
          if (h > maxH) maxH = h;
        } else {
          pos.setY(i, -4);
        }
      }
      geo.computeVertexNormals();
      const mat = new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying float vWorldY;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldY = wp.y;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uMistColor;
          uniform vec3 uPeakColor;
          uniform float uMaxY;
          varying float vWorldY;
          void main() {
            float h = clamp((vWorldY + 1.2) / max(1.0, uMaxY), 0.0, 1.0);
            vec3 col = mix(uMistColor, uPeakColor, smoothstep(0.08, 0.78, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        uniforms: {
          uMistColor: { value: new THREE.Color(mistColorHex) },
          uPeakColor: { value: new THREE.Color(peakColorHex) },
          uMaxY: { value: maxH }
        },
        side: THREE.BackSide,
        fog: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = -5;
      this.scene.add(mesh);
    };

    // 3 atmospheric mountain silhouette rings blending golden-rose base mist to twilight-indigo peaks
    makeRing(95, 3.2, 8.5, '#7e4c62', '#2f2648', 0.6);
    makeRing(130, 4.8, 13.5, '#b06760', '#3d2d57', 2.4);
    makeRing(175, 6.2, 19.5, '#d88c66', '#56396b', 4.1);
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
            gl_FragColor = vec4(col, alpha);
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

  private buildSculptedTerrain(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(164, 164, 160, 160);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tmpColor = new THREE.Color();

    const cCobble = new THREE.Color('#b4a088');
    const cCobbleAlt = new THREE.Color('#8e7f6d');
    const cSand = new THREE.Color('#d8b982');
    const cBeachSand = new THREE.Color('#ebd09b');
    const cSeaBed = new THREE.Color('#1f5e73');
    const cPondBed = new THREE.Color('#39505a');
    const cGrove = new THREE.Color('#5a8745');
    const cGroveLight = new THREE.Color('#7da852');
    const cTwilightMoss = new THREE.Color('#365239');
    const cQuarry = new THREE.Color('#7e786e');
    const cSlate = new THREE.Color('#63647b');
    const cPeak = new THREE.Color('#8a88a8');
    const cMeadow = new THREE.Color('#648249');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const pd = Math.hypot((x - POND_CENTER_X) / 3.9, (z - POND_CENTER_Z) / 2.85);
      const plazaDist = Math.hypot(x, z);
      const northRoadCenter = z < -12 ? Math.sin((z + 12) * 0.09) * 3.0 : 0;
      const onPath =
        plazaDist < 3.2 ||
        (Math.abs(x) < 1.8 && z > -14 && z < 32.5) ||
        (z <= -12 && z > -60 && Math.abs(x - northRoadCenter) < 2.2) ||
        (Math.abs(z - 0.5) < 1.35 && Math.abs(x) < 4.6);

      const noise = (Math.sin(x * 0.9 + z * 0.7) + Math.cos(x * 0.45 - z * 1.1)) * 0.25 + 0.5;

      if (y > 1.35) {
        const rockMix = smoothstep(1.35, 5.2, y);
        tmpColor.copy(cSlate).lerp(cPeak, rockMix * 0.72 + noise * 0.28);
      } else if (z > 32 && y < -0.1) {
        const bedMix = smoothstep(-0.85, -0.1, y);
        tmpColor.copy(cSeaBed).lerp(cSand, bedMix);
      } else if (z > 16 && !onPath) {
        const beachMix = smoothstep(16, 26, z);
        tmpColor.copy(cMeadow).lerp(cBeachSand, beachMix * (0.85 + noise * 0.15));
      } else if (y < -0.14 || pd < 1.05) {
        const shoreMix = smoothstep(-0.46, 0.0, y);
        tmpColor.copy(cPondBed).lerp(cSand, shoreMix);
      } else if (pd < 1.26) {
        tmpColor.copy(cSand).lerp(cMeadow, smoothstep(1.05, 1.26, pd));
      } else if (onPath) {
        tmpColor.copy(cCobbleAlt).lerp(cCobble, noise);
      } else if (z < -13) {
        const ridgeMix = smoothstep(-32, -52, z) * smoothstep(8, 22, Math.abs(x));
        tmpColor.copy(cTwilightMoss).lerp(cGrove, noise * 0.45).lerp(cSlate, ridgeMix * 0.78);
      } else if (x < -1.8 && z < 2.1) {
        tmpColor.copy(cGrove).lerp(cGroveLight, noise);
      } else if (x > 2.6 && z < 0.8) {
        tmpColor.copy(cQuarry).lerp(cSlate, smoothstep(0.05, 0.5, y) * 0.6);
      } else {
        tmpColor.copy(cMeadow).lerp(cGrove, noise * 0.45);
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const grassTex = this.textures.getRepeat('grass', 28, 28);
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.03,
      flatShading: false,
      ...(grassTex.map ? { map: grassTex.map } : {}),
      ...(grassTex.normalMap ? { normalMap: grassTex.normalMap, normalScale: new THREE.Vector2(0.75, 0.75) } : {}),
      ...(grassTex.bumpMap ? { bumpMap: grassTex.bumpMap, bumpScale: 0.06 } : {}),
      ...(grassTex.roughnessMap ? { roughnessMap: grassTex.roughnessMap } : {})
    });
    applyTwilightShader(terrainMat, { rimStrength: 0.22, shadowStrength: 0.36, celSpecular: 0.06 });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  private buildInstancedGrass(): void {
    const tuftCount = 1100;
    // 5-blade curved tapered grass tuft with base-to-tip vertex color gradient
    const positions: number[] = [];
    const colors: number[] = [];
    const cBase = new THREE.Color('#2e5226');
    const cMid = new THREE.Color('#5e8c3e');
    const cTip = new THREE.Color('#a6c463');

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
      roughness: 0.85,
      side: THREE.DoubleSide
    });
    applyTwilightShader(bladeMat, {
      rimStrength: 0.48,
      shadowStrength: 0.34,
      celSpecular: 0.06,
      windSway: { amplitude: 0.11, speed: 2.1, timeUniform: this.windTimeUniform }
    });

    const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const tints = ['#ffffff', '#e8f5d0', '#d8ecc4', '#f2f0d4'];

    let placed = 0;
    let seed = 91;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const placeTuft = (gx: number, gz: number, scaleBias = 1.0): boolean => {
      if (placed >= tuftCount) return false;
      const y = getTerrainHeight(gx, gz);
      const onWall =
        (Math.abs(gz - NORTH_WALL_Z) < 1.05 && Math.abs(gx) > GATE_ARCH_HALF_W) ||
        (Math.abs(gz - SOUTH_WALL_Z) < 1.05 && Math.abs(gx) > SOUTH_ARCH_HALF_W && Math.abs(gx) < 13.0) ||
        (Math.abs(Math.abs(gx) - 12.4) < 0.95 && gz > NORTH_WALL_Z && gz < SOUTH_WALL_Z);
      const onGuild = Math.hypot(gx + 8.4, gz + 5.4) < 2.6;
      const onBeachOrSea = gz > 19.5 || isOnCoastalDock(gx, gz);
      if (y < -0.04 || y > 1.35 || onWall || onGuild || onBeachOrSea) return false;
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

    // ~400 edge tufts framing cobblestone plaza, N-S avenue, pond shoreline & wall/buttress bases
    for (let i = 0; i < 420 && placed < 400; i++) {
      const mode = i % 4;
      if (mode === 0) {
        // Plaza ring border skipping N/S/E/W road openings
        const ang = rand() * Math.PI * 2;
        const r = 3.18 + rand() * 1.17;
        const gx = Math.cos(ang) * r;
        const gz = Math.sin(ang) * r;
        if (Math.abs(gx) < 1.45 || Math.abs(gz - 0.5) < 1.15) continue;
        placeTuft(gx, gz, 0.92);
      } else if (mode === 1) {
        // N-S avenue edges skipping gatehouse footprint
        const side = rand() > 0.5 ? 1 : -1;
        const gx = side * (1.36 + rand() * 0.99);
        const gz = -11.5 + rand() * 19.7;
        if (Math.abs(gz - NORTH_WALL_Z) < 1.5 || Math.hypot(gx, gz) < 3.25) continue;
        placeTuft(gx, gz, 0.88);
      } else if (mode === 2) {
        // Pond shoreline edge
        const ang = rand() * Math.PI * 2;
        const pr = 1.06 + rand() * 0.32;
        placeTuft(POND_CENTER_X + Math.cos(ang) * 3.9 * pr, POND_CENTER_Z + Math.sin(ang) * 2.85 * pr, 1.06);
      } else {
        // Keep wall & buttress bases
        const side = rand() > 0.5 ? 1 : -1;
        const gx = side * (11.1 + rand() * 0.65);
        const gz = -7.2 + rand() * 14.5;
        placeTuft(gx, gz, 1.02);
      }
    }

    // ~320 tufts across courtyard Whisperwood & meadows
    for (let attempt = 0; attempt < 950 && placed < 720; attempt++) {
      const gx = (rand() - 0.5) * 26;
      const gz = (rand() - 0.5) * 22;
      const pd = Math.hypot((gx - POND_CENTER_X) / 4.0, (gz - POND_CENTER_Z) / 2.9);
      const onPath =
        Math.hypot(gx, gz) < 3.35 ||
        (Math.abs(gx) < 1.8 && gz > -12.6 && gz < 12.0) ||
        (Math.abs(gz - 0.5) < 1.4 && Math.abs(gx) < 4.6);
      if (pd < 1.06 || onPath) continue;
      placeTuft(gx, gz, 1.0);
    }

    // ~380 tufts across northern Whisperwood forest floor (z ∈ [-54, -14])
    for (let attempt = 0; attempt < 1100 && placed < tuftCount; attempt++) {
      const gx = (rand() - 0.5) * 76;
      const gz = -14 - rand() * 42;
      const roadCenter = Math.sin((gz + 12) * 0.09) * 3.0;
      if (Math.abs(gx - roadCenter) < 2.6) continue;
      placeTuft(gx, gz, 1.08);
    }

    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    this.grassMesh = inst;
    this.scene.add(inst);
  }

  private buildWorld(): void {
    const cobblePlaza = this.textures.getRepeat('cobble', 3, 3);
    const cobbleRoad = this.textures.getRepeat('cobble', 1.4, 5.5);
    const masonryLong = this.textures.getRepeat('masonry', 6, 1.4);
    const masonrySide = this.textures.getRepeat('masonry', 4.5, 1.2);
    const masonryBlock = this.textures.getRepeat('masonry', 1.5, 1.5);
    const timberPlank = this.textures.getRepeat('timber', 2, 1);
    const timberDock = this.textures.getRepeat('timber', 1, 2);
    const barkTex = this.textures.getRepeat('bark', 1, 2);
    const slateRoof = this.textures.getRepeat('slate', 2.4, 1.6);
    const runesTex = this.textures.getRepeat('runes', 1, 1.6);

    const nScale = (sx: number, sy = sx) => new THREE.Vector2(sx, sy);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#b4a99d',
      roughness: 0.85,
      ...(masonryBlock.map ? { map: masonryBlock.map } : {}),
      ...(masonryBlock.normalMap ? { normalMap: masonryBlock.normalMap, normalScale: nScale(1.0) } : {}),
      ...(masonryBlock.bumpMap ? { bumpMap: masonryBlock.bumpMap, bumpScale: 0.06 } : {}),
      ...(masonryBlock.roughnessMap ? { roughnessMap: masonryBlock.roughnessMap } : {})
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#8f847c',
      roughness: 0.88,
      ...(masonryLong.map ? { map: masonryLong.map } : {}),
      ...(masonryLong.normalMap ? { normalMap: masonryLong.normalMap, normalScale: nScale(1.05) } : {}),
      ...(masonryLong.bumpMap ? { bumpMap: masonryLong.bumpMap, bumpScale: 0.07 } : {}),
      ...(masonryLong.roughnessMap ? { roughnessMap: masonryLong.roughnessMap } : {})
    });
    const sideWallStoneMat = new THREE.MeshStandardMaterial({
      color: '#91877e',
      roughness: 0.88,
      ...(masonrySide.map ? { map: masonrySide.map } : {}),
      ...(masonrySide.normalMap ? { normalMap: masonrySide.normalMap, normalScale: nScale(0.95) } : {}),
      ...(masonrySide.bumpMap ? { bumpMap: masonrySide.bumpMap, bumpScale: 0.06 } : {}),
      ...(masonrySide.roughnessMap ? { roughnessMap: masonrySide.roughnessMap } : {})
    });
    const cobbleMat = new THREE.MeshStandardMaterial({
      color: '#d8c9b4',
      roughness: 0.78,
      ...(cobblePlaza.map ? { map: cobblePlaza.map } : {}),
      ...(cobblePlaza.normalMap ? { normalMap: cobblePlaza.normalMap, normalScale: nScale(1.1) } : {}),
      ...(cobblePlaza.bumpMap ? { bumpMap: cobblePlaza.bumpMap, bumpScale: 0.08 } : {}),
      ...(cobblePlaza.roughnessMap ? { roughnessMap: cobblePlaza.roughnessMap } : {})
    });
    const roadMat = new THREE.MeshStandardMaterial({
      color: '#cdbea8',
      roughness: 0.8,
      ...(cobbleRoad.map ? { map: cobbleRoad.map } : {}),
      ...(cobbleRoad.normalMap ? { normalMap: cobbleRoad.normalMap, normalScale: nScale(1.05) } : {}),
      ...(cobbleRoad.bumpMap ? { bumpMap: cobbleRoad.bumpMap, bumpScale: 0.07 } : {}),
      ...(cobbleRoad.roughnessMap ? { roughnessMap: cobbleRoad.roughnessMap } : {})
    });
    const plasterMat = new THREE.MeshStandardMaterial({ color: '#ece0c9', roughness: 0.86 });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#a37247',
      roughness: 0.8,
      ...(timberPlank.map ? { map: timberPlank.map } : {}),
      ...(timberPlank.normalMap ? { normalMap: timberPlank.normalMap, normalScale: nScale(0.9) } : {}),
      ...(timberPlank.bumpMap ? { bumpMap: timberPlank.bumpMap, bumpScale: 0.06 } : {}),
      ...(timberPlank.roughnessMap ? { roughnessMap: timberPlank.roughnessMap } : {})
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: '#63442a',
      roughness: 0.85,
      ...(timberDock.map ? { map: timberDock.map } : {}),
      ...(timberDock.normalMap ? { normalMap: timberDock.normalMap, normalScale: nScale(0.9) } : {}),
      ...(timberDock.bumpMap ? { bumpMap: timberDock.bumpMap, bumpScale: 0.05 } : {}),
      ...(timberDock.roughnessMap ? { roughnessMap: timberDock.roughnessMap } : {})
    });
    const barkMat = new THREE.MeshStandardMaterial({
      color: '#6f523c',
      roughness: 0.92,
      ...(barkTex.map ? { map: barkTex.map } : {}),
      ...(barkTex.normalMap ? { normalMap: barkTex.normalMap, normalScale: nScale(1.15) } : {}),
      ...(barkTex.bumpMap ? { bumpMap: barkTex.bumpMap, bumpScale: 0.09 } : {}),
      ...(barkTex.roughnessMap ? { roughnessMap: barkTex.roughnessMap } : {})
    });
    const roofSlateMat = new THREE.MeshStandardMaterial({
      color: '#8e84ab',
      roughness: 0.76,
      ...(slateRoof.map ? { map: slateRoof.map } : {}),
      ...(slateRoof.normalMap ? { normalMap: slateRoof.normalMap, normalScale: nScale(1.0) } : {}),
      ...(slateRoof.bumpMap ? { bumpMap: slateRoof.bumpMap, bumpScale: 0.06 } : {}),
      ...(slateRoof.roughnessMap ? { roughnessMap: slateRoof.roughnessMap } : {})
    });
    const runeStoneMat = new THREE.MeshStandardMaterial({
      color: '#b8c4d8',
      roughness: 0.62,
      metalness: 0.14,
      emissive: '#0c4a6e',
      emissiveIntensity: 0.65,
      ...(runesTex.map ? { map: runesTex.map, emissiveMap: runesTex.map } : {}),
      ...(runesTex.normalMap ? { normalMap: runesTex.normalMap, normalScale: nScale(1.2) } : {}),
      ...(runesTex.bumpMap ? { bumpMap: runesTex.bumpMap, bumpScale: 0.08 } : {}),
      ...(runesTex.roughnessMap ? { roughnessMap: runesTex.roughnessMap } : {})
    });

    for (const m of [stoneMat, darkStoneMat, sideWallStoneMat, cobbleMat, roadMat, plasterMat, woodMat, darkWoodMat, barkMat, roofSlateMat, runeStoneMat]) {
      applyTwilightShader(m, { rimStrength: 0.38, shadowStrength: 0.42 });
    }

    const makeFoliageMat = (
      kind: 'oak' | 'pine' | 'willow' | 'yew',
      tint: string,
      swayAmp: number,
      swaySpeed: number
    ): THREE.MeshStandardMaterial => {
      const tex = this.textures.getFoliage(kind);
      const mat = new THREE.MeshStandardMaterial({
        color: tex ? '#ffffff' : tint,
        roughness: 0.82,
        side: THREE.DoubleSide,
        depthWrite: true,
        ...(tex ? { map: tex, alphaTest: 0.28, transparent: true } : {})
      });
      applyTwilightShader(mat, {
        rimStrength: 0.54,
        shadowStrength: 0.38,
        celSpecular: 0.14,
        windSway: { amplitude: swayAmp, speed: swaySpeed, timeUniform: this.windTimeUniform }
      });
      return mat;
    };

    const pineMat = makeFoliageMat('pine', '#315e32', 0.045, 1.35);
    const oakLeafMat = makeFoliageMat('oak', '#5c8a3d', 0.05, 1.5);
    const willowMat = makeFoliageMat('willow', '#6b8e50', 0.065, 1.85);
    const yewMat = makeFoliageMat('yew', '#274734', 0.04, 1.25);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.74, roughness: 0.32 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', metalness: 0.82, roughness: 0.26 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2a2e36', metalness: 0.78, roughness: 0.42 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffb048',
      emissive: '#e85d0a',
      emissiveIntensity: 1.85,
      roughness: 0.3
    });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffd68a',
      emissive: '#ff9e2c',
      emissiveIntensity: 1.65,
      roughness: 0.25
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#0284c7',
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.32,
      flatShading: true
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#06b6d4',
      emissiveIntensity: 1.5,
      roughness: 0.22
    });

    const castShadowMesh = (mesh: THREE.Mesh, receive = true) => {
      mesh.castShadow = true;
      mesh.receiveShadow = receive;
      return mesh;
    };

    // 1. Sculpted Textured Terrain + Cobblestone Plaza & North Gate Road
    this.groundMesh = this.buildSculptedTerrain();
    this.scene.add(this.groundMesh);

    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.25, 0.08, 24), cobbleMat);
    plazaDisc.position.set(0, 0.01, 0);
    plazaDisc.receiveShadow = true;
    this.scene.add(plazaDisc);

    // North cobblestone avenue running RIGHT THROUGH the raised Gatehouse archway
    const northRoad = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.06, 17.5), roadMat);
    northRoad.position.set(0, 0.015, -3.5);
    northRoad.receiveShadow = true;
    this.scene.add(northRoad);

    // 2. Keep Walls (split cleanly for open walkable Gatehouse arch!)
    const leftBackWall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(11.1, 4.0, 1.4), darkStoneMat));
    leftBackWall.position.set(-7.65, 1.9, NORTH_WALL_Z);
    const rightBackWall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(11.1, 4.0, 1.4), darkStoneMat));
    rightBackWall.position.set(7.65, 1.9, NORTH_WALL_Z);
    this.scene.add(leftBackWall, rightBackWall);

    for (let x = -11.5; x <= 11.5; x += 2.3) {
      if (Math.abs(x) < 2.2) continue;
      const merlon = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.55), stoneMat));
      merlon.position.set(x, 4.35, NORTH_WALL_Z);
      this.scene.add(merlon);
    }

    const leftWall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.3, 18.2), sideWallStoneMat));
    leftWall.position.set(-12.4, 1.55, -0.4);
    const rightWall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.3, 18.2), sideWallStoneMat));
    rightWall.position.set(12.4, 1.55, -0.4);
    this.scene.add(leftWall, rightWall);

    for (const side of [-1, 1]) {
      const wx = side * 12.4;
      for (let wz = -6.6; wz <= 7.8; wz += 2.4) {
        const sMerlon = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 1.15), stoneMat));
        sMerlon.position.set(wx, 3.55, wz);
        this.scene.add(sMerlon);
      }
      const buttressGeo = this.createGothicButtressGeo(0.85, 3.1, 1.05);
      for (const bz of [-4.2, 0.4, 4.8]) {
        const buttress = castShadowMesh(new THREE.Mesh(buttressGeo, stoneMat));
        buttress.position.set(wx - side * 0.65, -0.1, bz);
        if (side === 1) buttress.rotation.y = Math.PI;
        this.scene.add(buttress);
      }
      const pillar = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.22, 4.4, 18), stoneMat));
      pillar.position.set(wx, 2.1, 8.4);
      const pCap = castShadowMesh(new THREE.Mesh(this.createFlaredSpireGeo(1.22, 1.75, 18), roofSlateMat));
      pCap.position.set(wx, 4.28, 8.4);
      this.scene.add(pillar, pCap);

      for (const tz of [-3.6, 1.6]) {
        const sCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(wx - side * 0.68, 2.15, tz),
          new THREE.Vector3(wx - side * 0.88, 2.25, tz),
          new THREE.Vector3(wx - side * 1.02, 2.38, tz)
        ]);
        const brk = new THREE.Mesh(new THREE.TubeGeometry(sCurve, 12, 0.026, 8, false), ironMat);
        const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 10), darkWoodMat);
        hdl.position.set(wx - side * 1.02, 2.4, tz);
        const flm = this.createLayeredFlame(0.95);
        flm.position.set(wx - side * 1.02, 2.58, tz);
        this.torchFlames.push(flm);
        this.scene.add(brk, hdl, flm);
        this.addGlowHalo(new THREE.Vector3(wx - side * 1.02, 2.75, tz), '#ff9b3d', 1.35, wzPhase(tz));
      }
      const sLight = new THREE.PointLight('#ff9b3d', 1.8, 10.5);
      sLight.position.set(wx - side * 1.5, 2.6, -1.0);
      this.sideTorchLights.push(sLight);
      this.scene.add(sLight);
    }

    const makeTower = (x: number, z: number) => {
      const base = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.94, 6.2, 20), stoneMat));
      base.position.set(x, 2.9, z);
      const collar = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.7, 0.48, 20), darkStoneMat));
      collar.position.set(x, 5.95, z);
      const roof = castShadowMesh(new THREE.Mesh(this.createFlaredSpireGeo(2.05, 3.35, 22), roofSlateMat));
      roof.position.set(x, 6.18, z);
      const finialPts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.11, 0.14),
        new THREE.Vector2(0.05, 0.35),
        new THREE.Vector2(0.09, 0.56),
        new THREE.Vector2(0.02, 1.05),
        new THREE.Vector2(0.0, 1.1)
      ];
      const finial = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 12), goldMat);
      finial.position.set(x, 9.42, z);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.16), windowGlowMat);
      slit.position.set(x, 4.1, z + 1.66);
      this.scene.add(base, collar, roof, finial, slit);
      this.addGlowHalo(new THREE.Vector3(x, 4.1, z + 1.82), '#ffaa42', 1.4, x * 0.3);
    };
    makeTower(-12.2, NORTH_WALL_Z);
    makeTower(12.2, NORTH_WALL_Z);

    // Pointed Gothic Stone Gatehouse with beveled voussoir trim & RAISED wrought-iron portcullis
    const gateFacadeGeo = this.createGothicArchFacadeGeo(6.4, 5.95, 1.46, 2.45, 4.25, 2.5);
    const gateFacade = castShadowMesh(new THREE.Mesh(gateFacadeGeo, stoneMat));
    gateFacade.position.set(0, -0.05, NORTH_WALL_Z + 0.35);
    this.scene.add(gateFacade);

    const gateCornice = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.38, 2.85), darkStoneMat));
    gateCornice.position.set(0, 6.02, NORTH_WALL_Z + 0.35);
    this.scene.add(gateCornice);

    // Pointed Gothic voussoir arch trim front & back
    const archTrimL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.54, 2.35, 0),
      new THREE.Vector3(-1.38, 3.35, 0),
      new THREE.Vector3(0, 4.38, 0)
    ]);
    const archTrimR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.54, 2.35, 0),
      new THREE.Vector3(1.38, 3.35, 0),
      new THREE.Vector3(0, 4.38, 0)
    ]);
    for (const tz of [NORTH_WALL_Z + 1.62, NORTH_WALL_Z - 0.92]) {
      const mL = castShadowMesh(new THREE.Mesh(new THREE.TubeGeometry(archTrimL, 14, 0.17, 10, false), darkStoneMat));
      mL.position.z = tz;
      const mR = castShadowMesh(new THREE.Mesh(new THREE.TubeGeometry(archTrimR, 14, 0.17, 10, false), darkStoneMat));
      mR.position.z = tz;
      this.scene.add(mL, mR);
    }

    // Raised Iron Portcullis (bottom spikes sit above y = 3.16 leaving open walkable Gothic archway)
    for (let px = -1.15; px <= 1.16; px += 0.46) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 1.35, 10), ironMat);
      bar.position.set(px, 3.92, NORTH_WALL_Z + 0.72);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.24, 6), ironMat);
      spike.rotation.x = Math.PI;
      spike.position.set(px, 3.16, NORTH_WALL_Z + 0.72);
      this.scene.add(bar, spike);
    }
    for (const py of [3.55, 4.15]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.08), ironMat);
      hBar.position.set(0, py, NORTH_WALL_Z + 0.72);
      this.scene.add(hBar);
    }

    // Open double oak gate doors with wrought-iron S-scroll hinges flanking the passageway
    for (const side of [-1, 1] as const) {
      const door = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 1.25), darkWoodMat));
      door.position.set(side * 1.34, 1.55, NORTH_WALL_Z - 0.35);
      const scroll = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 1.22, 1.1, NORTH_WALL_Z + 0.12),
        new THREE.Vector3(side * 1.22, 1.55, NORTH_WALL_Z - 0.22),
        new THREE.Vector3(side * 1.22, 1.98, NORTH_WALL_Z - 0.62),
        new THREE.Vector3(side * 1.22, 2.24, NORTH_WALL_Z - 0.42)
      ]);
      const ironScroll = new THREE.Mesh(new THREE.TubeGeometry(scroll, 16, 0.025, 8, false), ironMat);
      this.scene.add(door, ironScroll);
    }

    // Twin flickering Gatehouse braziers framing the road
    this.addStoneBrazier(-2.2, -6.5, stoneMat, ironMat, flameMat);
    this.addStoneBrazier(2.2, -6.5, stoneMat, ironMat, flameMat);

    // Courtyard wrought-iron lanterns
    this.addLanternPost(-2.4, 1.8, woodMat, ironMat, windowGlowMat);
    this.addLanternPost(2.5, 4.2, woodMat, ironMat, windowGlowMat);
    this.addLanternPost(-3.2, -3.2, woodMat, ironMat, windowGlowMat);

    // 3. Half-Timbered Guildhall (Northwest Courtyard)
    const ghX = -8.4;
    const ghZ = -5.4;
    const guildGroup = new THREE.Group();
    guildGroup.position.set(ghX, getTerrainHeight(ghX, ghZ), ghZ);

    const ghPlinth = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.0, 3.1), stoneMat));
    ghPlinth.position.y = 0.05;
    const ghBody = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.25, 2.8), plasterMat));
    ghBody.position.y = 1.65;

    for (const bx of [-1.98, -0.65, 0.65, 1.98]) {
      const postF = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.32, 0.12), darkWoodMat));
      postF.position.set(bx, 1.65, 1.42);
      const postB = postF.clone();
      postB.position.z = -1.42;
      guildGroup.add(postF, postB);
    }
    for (const by of [0.62, 1.72, 2.75]) {
      const beamF = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.12, 0.14, 0.12), darkWoodMat));
      beamF.position.set(0, by, 1.42);
      guildGroup.add(beamF);
    }
    for (const side of [-1.32, 1.32]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), darkWoodMat);
      brace.position.set(side, 2.22, 1.42);
      brace.rotation.z = side > 0 ? 0.55 : -0.55;
      guildGroup.add(brace);
    }
    for (const bz of [-1.36, 0, 1.36]) {
      const sidePost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.32, 0.14), darkWoodMat);
      sidePost.position.set(2.02, 1.65, bz);
      guildGroup.add(sidePost);
    }

    const ghRoof = castShadowMesh(
      new THREE.Mesh(this.createConcaveGableRoofGeo(3.2, 2.15, 4.5), roofSlateMat)
    );
    ghRoof.rotation.y = Math.PI / 2;
    ghRoof.position.y = 2.95;
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.16, 0.18), darkWoodMat);
    ridgeBeam.position.y = 4.92;
    for (const rx of [-2.22, 2.22]) {
      const bargeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.7), darkWoodMat);
      bargeL.position.set(rx, 3.92, 0.85);
      bargeL.rotation.x = 0.82;
      const bargeR = bargeL.clone();
      bargeR.position.z = -0.85;
      bargeR.rotation.x = -0.82;
      guildGroup.add(bargeL, bargeR);
    }
    const ghButtressGeo = this.createGothicButtressGeo(0.45, 2.2, 0.55);
    for (const bx of [-1.85, 1.85]) {
      const gb = castShadowMesh(new THREE.Mesh(ghButtressGeo, stoneMat));
      gb.position.set(bx, 0.05, 1.35);
      gb.rotation.y = -Math.PI / 2;
      guildGroup.add(gb);
    }
    const ghChimney = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.95, 0.58), darkStoneMat));
    ghChimney.position.set(-1.35, 4.45, -0.55);

    const winPositions: [number, number, number, number][] = [
      [-1.3, 1.25, 1.45, 0],
      [1.3, 1.25, 1.45, 0],
      [0, 2.22, 1.45, 0],
      [2.05, 2.05, 0.65, Math.PI / 2]
    ];
    for (const [wx, wy, wz, wRot] of winPositions) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.08), darkWoodMat);
      frame.position.set(wx, wy, wz);
      frame.rotation.y = wRot;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.1), windowGlowMat);
      pane.position.set(wx, wy, wz);
      pane.rotation.y = wRot;
      guildGroup.add(frame, pane);
    }
    this.addGlowHalo(new THREE.Vector3(ghX, getTerrainHeight(ghX, ghZ) + 2.1, ghZ + 1.6), '#ffaa42', 2.1, 1.2);
    const ghDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.4, 0.12), darkWoodMat);
    ghDoor.position.set(0, 1.25, 1.44);
    guildGroup.add(ghPlinth, ghBody, ghRoof, ridgeBeam, ghChimney, ghDoor);

    const awningRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 2.3), roofSlateMat));
    awningRoof.position.set(2.95, 2.35, 1.05);
    awningRoof.rotation.z = -0.22;
    const awnPost1 = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), darkWoodMat));
    awnPost1.position.set(3.82, 1.05, 0.15);
    const awnPost2 = awnPost1.clone();
    awnPost2.position.set(3.82, 1.05, 1.95);
    guildGroup.add(awningRoof, awnPost1, awnPost2);
    this.scene.add(guildGroup);

    // Artisan Crafting Workbench (`craft_arrow_shafts`) — clear of Guildhall awning & Courtyard Pine
    const wbX = -3.7;
    const wbZ = -3.7;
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
    this.registerInteractive(benchGroup, {
      type: 'crafting',
      id: 'craft_arrow_shafts',
      name: 'Artisan Workbench'
    });

    // 4. Central Courtyard Hearth & Campfire (`cook_shrimp`) — charred logs + layered flame tongues
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(0, getTerrainHeight(0, 0), 0);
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

    // 5. Whisperwood Grove Organic Gnarled Trees with Alpha-Blended Leaf Canopy Cards
    const addTreeRoots = (group: THREE.Group, scale: number, seed: number) => {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + seed * 0.45;
        const rCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(ang) * 0.16 * scale, 0.44 * scale, Math.sin(ang) * 0.16 * scale),
          new THREE.Vector3(Math.cos(ang + 0.16) * 0.44 * scale, 0.13 * scale, Math.sin(ang + 0.16) * 0.44 * scale),
          new THREE.Vector3(Math.cos(ang + 0.28) * 0.72 * scale, -0.08 * scale, Math.sin(ang + 0.28) * 0.72 * scale)
        ]);
        group.add(castShadowMesh(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 10, 0.082 * scale, 8, false), barkMat)));
      }
    };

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
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(0.05 * scale, 1.0 * scale, 0.04 * scale),
        new THREE.Vector3(-0.04 * scale, 2.2 * scale, -0.02 * scale),
        new THREE.Vector3(0, 3.65 * scale, 0)
      ]);
      const trunk = castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(tCurve, 12, 0.23 * scale, 0.045 * scale, 9), barkMat));
      treeGroup.add(trunk);
      if (nodeId) addTreeRoots(treeGroup, scale, x + z);

      // 24-32 radial drooping evergreen bough cards arranged in overlapping spiral tiers
      for (let t = 0; t < tierCount; t++) {
        const tf = t / Math.max(1, tierCount - 1);
        const tierY = (1.18 + tf * 2.55) * scale;
        const cardsInTier = t === tierCount - 1 ? 4 : Math.max(5, 7 - t);
        const cardLen = THREE.MathUtils.lerp(1.58, 0.68, tf) * scale;
        const cardWid = cardLen * 0.88;
        for (let c = 0; c < cardsInTier; c++) {
          const ang = (c / cardsInTier) * Math.PI * 2 + t * 0.68 + x * 0.2;
          const card = castShadowMesh(new THREE.Mesh(bowedCardGeo, mat));
          card.scale.set(cardWid, cardLen, 1);
          const dist = cardLen * 0.4;
          card.position.set(Math.cos(ang) * dist, tierY - 0.14 * scale, Math.sin(ang) * dist);
          card.rotation.order = 'YXZ';
          card.rotation.y = -ang + Math.PI * 0.5;
          card.rotation.x = THREE.MathUtils.lerp(1.18, 0.72, tf);
          treeGroup.add(card);
        }
      }
      // Crown spire tip cards
      for (const ry of [0, Math.PI * 0.5]) {
        const topCard = castShadowMesh(new THREE.Mesh(bowedCardGeo, mat));
        topCard.scale.set(0.72 * scale, 1.05 * scale, 1);
        topCard.position.set(0, 3.85 * scale, 0);
        topCard.rotation.y = ry;
        treeGroup.add(topCard);
      }
      if (nodeId) {
        addTreeHitCyl(treeGroup, 0.85 * scale, 3.4 * scale);
        this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
      }
      this.scene.add(treeGroup);
    };

    const makeOak = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(-0.08 * scale, 0.85 * scale, 0.06 * scale),
        new THREE.Vector3(0.08 * scale, 1.78 * scale, -0.04 * scale),
        new THREE.Vector3(0, 2.38 * scale, 0)
      ]);
      treeGroup.add(castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(tCurve, 12, 0.31 * scale, 0.14 * scale, 10), barkMat)));
      addTreeRoots(treeGroup, scale * 1.15, x - z);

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
        treeGroup.add(castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(bCurve, 10, 0.12 * scale, 0.045 * scale, 8), barkMat)));
      }

      // 30 layered domed oak-rosette foliage cards around branch tips & crown
      for (let ai = 0; ai < branchAnchors.length; ai++) {
        const [ax, ay, az] = branchAnchors[ai];
        const cardsHere = ai === 0 ? 6 : 5;
        for (let ci = 0; ci < cardsHere; ci++) {
          const ang = (ci / cardsHere) * Math.PI * 2 + ai * 0.7;
          const card = castShadowMesh(new THREE.Mesh(bowedCardGeo, oakLeafMat));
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
          treeGroup.add(card);
        }
      }
      addTreeHitCyl(treeGroup, 0.95 * scale, 3.2 * scale);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    const makeWillow = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(0.1 * scale, 0.9 * scale, -0.05 * scale),
        new THREE.Vector3(0.28 * scale, 1.95 * scale, 0.04 * scale),
        new THREE.Vector3(0.22 * scale, 2.5 * scale, 0)
      ]);
      treeGroup.add(castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(tCurve, 12, 0.28 * scale, 0.12 * scale, 10), barkMat)));
      addTreeRoots(treeGroup, scale * 1.1, z);

      // Crown branches
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.2 * scale, 2.15 * scale, 0),
          new THREE.Vector3(0.2 * scale + Math.cos(ang) * 0.65 * scale, 2.65 * scale, Math.sin(ang) * 0.65 * scale),
          new THREE.Vector3(0.2 * scale + Math.cos(ang) * 1.15 * scale, 2.48 * scale, Math.sin(ang) * 1.15 * scale)
        ]);
        treeGroup.add(castShadowMesh(new THREE.Mesh(createTaperedTubeGeo(bCurve, 8, 0.09 * scale, 0.03 * scale, 7), barkMat)));
      }
      // Crown canopy dome cards
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const topCard = castShadowMesh(new THREE.Mesh(bowedCardGeo, oakLeafMat));
        topCard.scale.set(1.38 * scale, 1.38 * scale, 1);
        topCard.position.set(
          0.2 * scale + Math.cos(ang) * 0.55 * scale,
          2.68 * scale + (i % 2) * 0.12 * scale,
          Math.sin(ang) * 0.55 * scale
        );
        topCard.rotation.order = 'YXZ';
        topCard.rotation.y = ang;
        topCard.rotation.x = -1.25;
        treeGroup.add(topCard);
      }
      // 18 cascading arched curtain willow cards draping around the full rim
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const rad = (0.94 + (i % 2) * 0.18) * scale;
        const curtain = castShadowMesh(new THREE.Mesh(bowedCardGeo, willowMat));
        curtain.scale.set(0.95 * scale, 1.98 * scale, 1);
        curtain.position.set(
          0.2 * scale + Math.cos(ang) * rad,
          1.56 * scale,
          Math.sin(ang) * rad
        );
        curtain.rotation.order = 'YXZ';
        curtain.rotation.y = -ang + Math.PI * 0.5;
        curtain.rotation.x = 0.08;
        treeGroup.add(curtain);
      }
      addTreeHitCyl(treeGroup, 0.95 * scale, 3.0 * scale);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    makeAlphaConifer(-6.4, -0.3, 1.05, pineMat, 'normal_tree', 'Courtyard Pine', 5);
    makeOak(-9.5, -1.2, 1.0, 'oak_tree', 'Oak Tree');
    makeWillow(-9.7, 2.5, 1.0, 'willow_tree', 'Willow Tree');
    makeAlphaConifer(-3.8, -6.5, 1.2, yewMat, 'yew_tree', 'Ancient Yew', 5);

    // Outer ridge conifers using lightweight alpha-card crowns (no cone/lathe umbrellas!)
    const ridgePines: [number, number, number][] = [
      [-9.6, -13.2, 1.3],
      [-5.4, -14.0, 1.45],
      [4.5, -13.6, 1.35],
      [9.4, -13.0, 1.25],
      [-15.8, -4.5, 1.35],
      [15.8, -3.2, 1.4]
    ];
    for (const [rx, rz, rs] of ridgePines) {
      makeAlphaConifer(rx, rz, rs, yewMat, null, 'Ridge Pine', 4);
    }

    // 6. Quarry Mining Outcrops (sculpted noise-displaced boulders + crystalline ore veins)
    const makeOreRock = (x: number, z: number, color: string, nodeId: string, name: string) => {
      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, getTerrainHeight(x, z), z);
      const baseRock = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(0.95, 2, x * 1.3 + z), stoneMat));
      baseRock.position.y = 0.54;
      baseRock.scale.set(1.22, 0.85, 1.08);
      const oreMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.28,
        metalness: 0.74,
        flatShading: false
      });
      applyTwilightShader(oreMat, { rimStrength: 0.55, shadowStrength: 0.3 });
      const v1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), oreMat);
      v1.position.set(0.26, 0.86, 0.24);
      const v2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), oreMat);
      v2.position.set(-0.28, 0.72, -0.22);
      const v3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), oreMat);
      v3.position.set(0.05, 1.02, -0.18);
      rockGroup.add(baseRock, v1, v2, v3);
      rockGroup.scale.setScalar(1.06);
      this.scene.add(rockGroup);
      this.registerInteractive(rockGroup, { type: 'gathering', id: nodeId, name });
    };
    makeOreRock(5.5, -2.1, '#f59e0b', 'copper_rock', 'Copper Vein');
    makeOreRock(7.6, -1.1, '#e2e8f0', 'tin_rock', 'Tin Vein');
    makeOreRock(6.2, -4.4, '#38bdf8', 'iron_rock', 'Iron Vein');
    makeOreRock(8.9, -4.1, '#334155', 'coal_rock', 'Coal Seam');
    makeOreRock(9.6, -6.0, '#6366f1', 'mithril_rock', 'Mithril Vein');

    // 7. Blacksmith Forge Pavilion (`smelt_bronze_bar`) + Torin's Armory Rack (`torins_armory`)
    const smithX = 5.9;
    const smithZ = 1.45;
    const smithGroup = new THREE.Group();
    smithGroup.position.set(smithX, getTerrainHeight(smithX, smithZ), smithZ);

    const furnace = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.05, 1.5), darkStoneMat));
    furnace.position.set(0.35, 0.92, -0.05);
    const chimney = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.15, 0.88), stoneMat));
    chimney.position.set(0.35, 2.95, -0.05);
    const chimneyCap = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 1.12), darkStoneMat));
    chimneyCap.position.set(0.35, 4.08, -0.05);
    const emberSlot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.88), flameMat);
    emberSlot.position.set(-0.5, 0.76, -0.05);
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

    smithGroup.add(furnace, chimney, chimneyCap, emberSlot, smithRoof, stump, anvil, trough);
    this.scene.add(smithGroup);
    this.registerInteractive(smithGroup, {
      type: 'smithing',
      id: 'smelt_bronze_bar',
      name: 'Oakhaven Forge'
    });

    // Torin's Armory Weapon Rack (`torins_armory`)
    const rackX = 7.9;
    const rackZ = 3.2;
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
    this.registerInteractive(rackGroup, {
      type: 'shop',
      id: 'torins_armory',
      name: "Torin's Armory"
    });

    const addCrate = (x: number, z: number, s = 1, rot = 0.2) => {
      const crate = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68 * s, 0.68 * s, 0.68 * s), woodMat));
      crate.position.set(x, getTerrainHeight(x, z) + 0.31 * s, z);
      crate.rotation.y = rot;
      this.scene.add(crate);
    };
    const addBarrel = (x: number, z: number) => {
      const barrel = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8), woodMat));
      barrel.position.set(x, getTerrainHeight(x, z) + 0.34, z);
      this.scene.add(barrel);
    };
    addCrate(3.65, -1.65, 1.0, 0.25);
    addCrate(4.25, -1.25, 0.78, -0.35);
    addBarrel(3.45, -1.0);

    // 8. Fishing Pond with Normal-Mapped Ripples, Shoreline Details & Higher-Tier Spots
    this.waterMesh = createWaterMesh({
      width: 8.6,
      depth: 6.5,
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
    this.waterMesh.position.set(POND_CENTER_X, 0.02, POND_CENTER_Z);
    this.scene.add(this.waterMesh);

    const reedMat = new THREE.MeshStandardMaterial({ color: '#4d6f3b', roughness: 0.9 });
    const cattailMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.85 });
    for (const [bx, bz, bs] of [
      [-9.5, 4.9, 0.42],
      [-8.6, 6.7, 0.38],
      [-3.4, 6.4, 0.35],
      [-3.2, 2.0, 0.34],
      [-7.6, 1.9, 0.4],
      [-9.8, 3.2, 0.32]
    ] as [number, number, number][]) {
      const boulder = castShadowMesh(
        new THREE.Mesh(this.createSculptedRockGeo(bs, 2, bx * 2.1 + bz), stoneMat)
      );
      boulder.scale.set(1.25, 0.72, 1.0);
      boulder.position.set(bx, getTerrainHeight(bx, bz) + bs * 0.25, bz);
      this.scene.add(boulder);
    }
    for (const [rx, rz] of [
      [-8.9, 2.5],
      [-9.2, 5.7],
      [-4.2, 6.9],
      [-3.6, 2.0]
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

    const dockGroup = new THREE.Group();
    const deckBaseY = 0.22;
    for (let i = 0; i < 8; i++) {
      const plank = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 1.48), woodMat));
      plank.position.set(-1.95 - i * 0.4, deckBaseY, 3.2);
      dockGroup.add(plank);
    }
    for (const bz of [2.66, 3.74]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.14), darkWoodMat);
      beam.position.set(-3.35, deckBaseY - 0.1, bz);
      dockGroup.add(beam);
    }
    for (const [px, pz] of [
      [-4.65, 2.52],
      [-4.65, 3.88],
      [-2.85, 2.52],
      [-2.85, 3.88]
    ]) {
      const piling = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 7), darkWoodMat));
      piling.position.set(px, 0.25, pz);
      dockGroup.add(piling);
    }
    const dockLanternGroup = new THREE.Group();
    const lanternPost = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 8), darkWoodMat));
    lanternPost.position.set(-1.7, 0.9, 3.0);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8), windowGlowMat);
    lanternGlass.position.set(-1.7, 1.65, 3.0);
    dockLanternGroup.add(lanternPost, lanternGlass);
    dockGroup.add(dockLanternGroup);
    this.lanternGroups.push(dockLanternGroup);
    this.lanternPositions.push(new THREE.Vector3(-1.7, 1.65, 3.0));
    this.scene.add(dockGroup);
    this.addGlowHalo(new THREE.Vector3(-1.7, 1.65, 3.0), '#ffaa42', 1.7, 2.7);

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
    makeFishingSpot(-4.9, 3.4, 'shrimp_spot', 'Shrimp Shallows');
    makeFishingSpot(-7.3, 5.2, 'trout_spot', 'Trout Rapids');
    makeFishingSpot(-6.4, 2.7, 'salmon_spot', 'Salmon Weir', '#fdba74');
    makeFishingSpot(-8.4, 4.6, 'lobster_spot', 'Lobster Cove', '#f87171');
    this.registerInteractive(dockGroup, { type: 'gathering', id: 'shrimp_spot', name: 'Shrimp Shallows' });

    // 9. Ancient Magic Shrine (South) + Veylan's Arcane Rune Table (`veylans_emporium`)
    const shrineGroup = new THREE.Group();
    const shrineY = getTerrainHeight(0, 6.4);
    shrineGroup.position.set(0, shrineY, 6.4);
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
    this.addGlowHalo(new THREE.Vector3(0, shrineY + 1.75, 6.4), '#38bdf8', 2.6, 3.1);

    // Veylan's Arcane Emporium Rune Table (`veylans_emporium`)
    const rtX = 2.8;
    const rtZ = 6.9;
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
    this.registerInteractive(rtGroup, {
      type: 'shop',
      id: 'veylans_emporium',
      name: "Veylan's Arcane Emporium"
    });

    // 10. Market Stall (`oakhaven_general`)
    const stallX = 4.6;
    const stallZ = 4.9;
    const stallGroup = new THREE.Group();
    stallGroup.position.set(stallX, getTerrainHeight(stallX, stallZ), stallZ);
    stallGroup.rotation.y = -0.35;

    const stallCounter = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.92, 0.95), woodMat));
    stallCounter.position.y = 0.44;
    const stallFabric = this.textures.get('fabric');
    const clothMaps = {
      ...(stallFabric.map ? { map: stallFabric.map } : {}),
      ...(stallFabric.normalMap ? { normalMap: stallFabric.normalMap, normalScale: nScale(0.18) } : {}),
      ...(stallFabric.bumpMap ? { bumpMap: stallFabric.bumpMap, bumpScale: 0.015 } : {}),
      ...(stallFabric.roughnessMap ? { roughnessMap: stallFabric.roughnessMap } : {})
    };
    const clothRed = new THREE.MeshStandardMaterial({ color: '#8a2c2c', roughness: 0.88, ...clothMaps });
    const clothCream = new THREE.MeshStandardMaterial({ color: '#d8c9ae', roughness: 0.9, ...clothMaps });
    applyTwilightShader(clothRed, { rimStrength: 0.42, shadowStrength: 0.38 });
    applyTwilightShader(clothCream, { rimStrength: 0.42, shadowStrength: 0.38 });
    for (let i = 0; i < 5; i++) {
      const sw = 2.6 / 5;
      const stripe = castShadowMesh(
        new THREE.Mesh(new THREE.BoxGeometry(sw, 0.14, 1.48), i % 2 === 0 ? clothRed : clothCream)
      );
      stripe.position.set(-1.3 + sw * (i + 0.5), 2.12, 0);
      stripe.rotation.x = 0.18;
      stallGroup.add(stripe);
    }
    for (const px of [-1.16, 1.16]) {
      const post = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.15, 6), darkWoodMat));
      post.position.set(px, 1.05, -0.45);
      stallGroup.add(post);
    }
    stallGroup.add(stallCounter, makeHitBox(2.6, 2.3, 1.6, 1.15));
    this.scene.add(stallGroup);
    addCrate(6.05, 4.75, 0.85, 0.4);
    addBarrel(6.05, 5.45);
    this.registerInteractive(stallGroup, {
      type: 'shop',
      id: 'oakhaven_general',
      name: 'Oakhaven General Supply'
    });

    // 11. All 6 Articulated NPCs with Quest Markers
    const npcSpecs: Array<{
      id: string;
      name: string;
      x: number;
      z: number;
      robe: string;
      trim: string;
      questId?: string;
    }> = [
      { id: 'elara', name: 'Elara', x: -1.6, z: 0.4, robe: '#9f4f2f', trim: '#e7c9a9', questId: 'hearth_of_oakhaven' },
      { id: 'torin', name: 'Torin', x: 3.9, z: 2.5, robe: '#475569', trim: '#e0b96e', questId: 'blades_for_the_watch' },
      { id: 'aldric', name: 'Captain Aldric', x: -1.9, z: -4.8, robe: '#1d4ed8', trim: '#eab308', questId: 'shadows_whisperwood' },
      { id: 'veylan', name: 'Veylan', x: 1.9, z: 5.7, robe: '#155e75', trim: '#67e8f9' },
      { id: 'mirabel', name: 'Lorekeeper Mirabel', x: -6.8, z: -3.1, robe: '#5b21b6', trim: '#ddd6fe', questId: 'sunken_shrine' },
      { id: 'garrick', name: 'Garrick', x: 3.1, z: 5.2, robe: '#7c2d12', trim: '#fbbf24', questId: 'kings_road_contraband' }
    ];

    for (const spec of npcSpecs) {
      const rig = createArticulatedNpc(spec, this.textures);
      rig.root.position.set(spec.x, getTerrainHeight(spec.x, spec.z), spec.z);
      this.scene.add(rig.root);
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
    this.playerRig = createArticulatedPlayer(this.textures);
    this.playerGroup = this.playerRig.root;
    const px = DEFAULT_IDLE_PLAYER_POS.x;
    const pz = DEFAULT_IDLE_PLAYER_POS.z;
    this.playerGroup.position.set(px, getTerrainHeight(px, pz), pz);
    this.playerGroup.rotation.y = Math.PI;
    this.scene.add(this.playerGroup);

    // 14. South Keep Exit Archway & Saltmere Cove (South Zone, z ∈ [+14, +62])
    const southRoad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 22.5), roadMat);
    southRoad.position.set(0, -0.02, 20.5);
    southRoad.receiveShadow = true;
    this.scene.add(southRoad);

    // Flanking stone pillars & low archway framing passable South Keep exit (|x| <= 3.6)
    for (const side of [-1, 1] as const) {
      const sWall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.0, 1.3), sideWallStoneMat));
      sWall.position.set(side * 8.2, 1.4, SOUTH_WALL_Z);
      const sPillar = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 4.1, 14), stoneMat));
      sPillar.position.set(side * (SOUTH_ARCH_HALF_W + 0.55), 1.95, SOUTH_WALL_Z);
      const sCap = castShadowMesh(new THREE.Mesh(this.createFlaredSpireGeo(1.08, 1.45, 14), roofSlateMat));
      sCap.position.set(side * (SOUTH_ARCH_HALF_W + 0.55), 4.0, SOUTH_WALL_Z);
      this.scene.add(sWall, sPillar, sCap);
      this.addStoneBrazier(side * (SOUTH_ARCH_HALF_W - 0.15), SOUTH_WALL_Z + 1.45, stoneMat, ironMat, flameMat);
    }

    // Saltmere Cove sunlit turquoise-to-sapphire ocean plane
    this.oceanWaterMesh = createWaterMesh({
      width: 148,
      depth: 42,
      segments: 56,
      deepColor: '#0b4a7a',
      shallowColor: '#1ecbe1',
      foamColor: '#ecfeff',
      sunColor: '#ffe0a3',
      twilightColor: '#3a7ca5',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR,
      normalMap: this.textures.getWaterNormal(1, 1),
      isOcean: true
    });
    this.oceanWaterMesh.position.set(0, -0.18, 52.5);
    this.scene.add(this.oceanWaterMesh);

    // Warm golden sunlit cove lighting accents
    const coveSunA = new THREE.PointLight('#ffdca0', 3.4, 34);
    coveSunA.position.set(-10, 8.5, 30);
    const coveSunB = new THREE.PointLight('#ffe5b4', 3.6, 36);
    coveSunB.position.set(12, 9.0, 36);
    this.scene.add(coveSunA, coveSunB);

    // Extended walkable wooden boardwalk piers over Saltmere Cove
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

    // Pier timber pilings & rope bollards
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
      [-1.85, 34.5],
      [1.85, 34.5],
      [-1.85, 49.5],
      [1.85, 49.5],
      [-12.8, 43.6],
      [12.8, 45.6]
    ] as Array<[number, number]>) {
      this.addLanternPost(lx, lz, darkWoodMat, ironMat, windowGlowMat, '#ffd080');
    }

    // Coastal fishing spots along Saltmere Cove piers
    makeFishingSpot(-3.4, 40.5, 'shrimp_spot', 'Cove Shrimp Shoals', '#a5f3fc');
    makeFishingSpot(-11.8, 41.2, 'trout_spot', 'Saltmere Trout Run', '#7dd3fc');
    makeFishingSpot(11.6, 43.0, 'salmon_spot', 'Harbor Salmon Weir', '#fdba74');
    makeFishingSpot(0.0, 54.0, 'lobster_spot', 'Deep Bay Lobster Pots', '#f87171');

    // Sunlit coastal palm trees & beach rocks
    const makePalmTree = (x: number, z: number, scale = 1.0) => {
      const palm = new THREE.Group();
      palm.position.set(x, getTerrainHeight(x, z), z);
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
    };
    for (const [px, pz, ps] of [
      [-10.5, 25.0, 1.05], [-17.5, 28.5, 1.2], [-24.0, 26.0, 0.95],
      [9.5, 24.5, 1.1], [16.8, 29.0, 1.15], [25.5, 27.5, 1.0],
      [-7.5, 31.2, 0.9], [7.8, 30.8, 0.95]
    ] as Array<[number, number, number]>) {
      makePalmTree(px, pz, ps);
    }
    for (const [rx, rz, rs] of [
      [-19.5, 33.5, 1.35], [20.5, 34.0, 1.45], [-29.0, 31.0, 2.1], [30.5, 30.0, 2.2]
    ] as Array<[number, number, number]>) {
      const rock = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(rs, 2, rx + rz), stoneMat));
      rock.scale.set(1.4, 0.72, 1.15);
      rock.position.set(rx, getTerrainHeight(rx, rz) + rs * 0.25, rz);
      this.scene.add(rock);
    }

    // 15. Whisperwood & Ironcrag Ridge (North Zone, z ∈ [-62, -14])
    // Winding mossy flagstone path north from the Gatehouse
    for (let z = -12.5; z >= -58; z -= 3.0) {
      const rx = Math.sin((z + 12) * 0.09) * 3.0;
      const nextRx = Math.sin((z - 3.0 + 12) * 0.09) * 3.0;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 3.35), roadMat);
      slab.position.set(rx, getTerrainHeight(rx, z) + 0.02, z);
      slab.rotation.y = Math.atan2(nextRx - rx, -3.0);
      slab.receiveShadow = true;
      this.scene.add(slab);
    }

    // Gnarled twilight trees (interactive willow_tree & yew_tree + ambient conifers)
    const northTreeSpecs: Array<[number, number, number, 'willow' | 'yew' | 'pine', string | null, string]> = [
      [-7.2, -18.5, 1.25, 'willow', 'willow_tree', 'Twilight Willow'],
      [7.4, -20.5, 1.3, 'willow', 'willow_tree', 'Whispering Willow'],
      [-14.5, -26.0, 1.35, 'yew', 'yew_tree', 'Ancient Yew'],
      [13.8, -29.0, 1.32, 'yew', 'yew_tree', 'Ironcrag Yew'],
      [-18.0, -36.5, 1.4, 'yew', 'yew_tree', 'Shadowed Yew'],
      [17.5, -39.5, 1.38, 'willow', 'willow_tree', 'Mossy Willow'],
      [-11.5, -15.5, 1.2, 'pine', null, 'Pine'],
      [11.0, -15.8, 1.18, 'pine', null, 'Pine'],
      [-22.0, -21.0, 1.5, 'pine', null, 'Pine'],
      [21.5, -22.5, 1.45, 'pine', null, 'Pine'],
      [-25.0, -33.0, 1.55, 'pine', null, 'Pine'],
      [24.5, -34.0, 1.6, 'pine', null, 'Pine'],
      [-24.0, -47.0, 1.55, 'pine', null, 'Pine'],
      [23.5, -48.0, 1.5, 'pine', null, 'Pine']
    ];
    for (const [tx, tz, sc, kind, nodeId, name] of northTreeSpecs) {
      const mat = kind === 'willow' ? willowMat : kind === 'yew' ? yewMat : pineMat;
      makeAlphaConifer(tx, tz, sc, mat, nodeId, name, kind === 'yew' ? 6 : 5);
    }

    // Weathered ancient stone ruins (broken arches, columns, rune plinths)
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
    };
    addRuinArch(-7.5, -30.5, 0.25);
    addRuinArch(7.0, -43.5, -0.3);

    // Glowing cyan/amber twilight crystals with point lights
    const amberCrystalMat = new THREE.MeshStandardMaterial({
      color: '#fcd34d',
      emissive: '#d97706',
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true
    });
    const crystalSpecs: Array<[number, number, string, THREE.Material]> = [
      [-9.0, -30.0, '#38bdf8', crystalMat],
      [9.2, -32.5, '#fbbf24', amberCrystalMat],
      [-10.2, -45.0, '#38bdf8', crystalMat],
      [8.5, -49.0, '#fbbf24', amberCrystalMat]
    ];
    for (const [cx, cz, hex, mat] of crystalSpecs) {
      const cy = getTerrainHeight(cx, cz);
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), mat);
      shard.scale.set(0.65, 2.2, 0.65);
      shard.position.set(cx, cy + 1.15, cz);
      this.scene.add(shard);
      const cLight = new THREE.PointLight(hex, 2.8, 16);
      cLight.position.set(cx, cy + 2.0, cz);
      this.scene.add(cLight);
      this.addGlowHalo(new THREE.Vector3(cx, cy + 1.4, cz), hex, 2.4, cx + cz);
    }

    // Ironcrag Ridge mining rock outcrops (`iron_rock`, `coal_rock`, `mithril_rock`, `adamantite_rock`)
    const makeNorthOreNode = (x: number, z: number, nodeId: string, name: string, veinHex: string) => {
      const node = new THREE.Group();
      node.position.set(x, getTerrainHeight(x, z), z);
      const body = castShadowMesh(new THREE.Mesh(this.createSculptedRockGeo(0.95, 2, x * 1.3 + z), darkStoneMat));
      body.scale.set(1.2, 0.85, 1.05);
      body.position.y = 0.48;
      const veinMat = new THREE.MeshStandardMaterial({
        color: veinHex,
        roughness: 0.32,
        metalness: 0.65
      });
      for (const [vx, vy, vz] of [
        [-0.35, 0.68, 0.42],
        [0.42, 0.56, 0.25],
        [0.05, 0.86, -0.2]
      ] as Array<[number, number, number]>) {
        const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), veinMat);
        vein.position.set(vx, vy, vz);
        node.add(vein);
      }
      node.add(body, makeHitBox(2.2, 1.6, 2.2, 0.75));
      this.scene.add(node);
      this.registerInteractive(node, { type: 'gathering', id: nodeId, name });
    };
    makeNorthOreNode(14.5, -36.0, 'iron_rock', 'Ironcrag Iron Vein', '#a8a29e');
    makeNorthOreNode(18.0, -43.5, 'coal_rock', 'Ironcrag Coal Seam', '#27272a');
    makeNorthOreNode(-15.5, -49.0, 'mithril_rock', 'Mithril Outcrop', '#3b82f6');
    makeNorthOreNode(15.5, -53.0, 'adamantite_rock', 'Adamantite Ridge', '#22c55e');

    // 16. Persistent Direct-World Roaming Monsters
    this.buildRoamingMonsters();
  }

  private buildRoamingMonsters(): void {
    for (const spawn of MONSTER_SPAWNS) {
      const def = getEnemyDef(spawn.enemyId);
      if (!def) continue;
      const rig = createArticulatedMonster(spawn.enemyId, def, this.textures);
      const y = getTerrainHeight(spawn.x, spawn.z);
      rig.root.position.set(spawn.x, y, spawn.z);
      this.scene.add(rig.root);

      const inst: WorldMonsterInstance = {
        spawnId: spawn.spawnId,
        enemyId: spawn.enemyId,
        name: def.name,
        combatLevel: def.combatLevel,
        rig,
        homeX: spawn.x,
        homeZ: spawn.z,
        radius: spawn.radius,
        speed: spawn.speed,
        phase: spawn.phase,
        movePhase: 0,
        attackPulse: 0,
        isDead: false,
        curX: spawn.x,
        curZ: spawn.z,
        aiState: 'idle',
        leashRadius: 10.0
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

  private buildParticles(): void {
    const pyreflyCount = 64;
    const pPositions = new Float32Array(pyreflyCount * 3);
    const pColors = new Float32Array(pyreflyCount * 3);
    this.pyreflyBasePos = new Float32Array(pyreflyCount * 3);
    this.pyreflyPhases = new Float32Array(pyreflyCount);
    const palette = [
      new THREE.Color('#fde047'),
      new THREE.Color('#67e8f9'),
      new THREE.Color('#86efac'),
      new THREE.Color('#c4b5fd')
    ];

    for (let i = 0; i < pyreflyCount; i++) {
      let bx = 0;
      let bz = 0;
      if (i < 18) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.8 + Math.random() * 2.5;
        bx = Math.cos(a) * r;
        bz = 6.4 + Math.sin(a) * r;
      } else if (i < 38) {
        bx = POND_CENTER_X + (Math.random() - 0.5) * 7.2;
        bz = POND_CENTER_Z + (Math.random() - 0.5) * 5.0;
      } else {
        bx = -6.2 + (Math.random() - 0.5) * 5.8;
        bz = -2.2 + (Math.random() - 0.5) * 4.8;
      }
      const by = getTerrainHeight(bx, bz) + 0.45 + Math.random() * 2.6;
      pPositions[i * 3] = bx;
      pPositions[i * 3 + 1] = by;
      pPositions[i * 3 + 2] = bz;
      this.pyreflyBasePos[i * 3] = bx;
      this.pyreflyBasePos[i * 3 + 1] = by;
      this.pyreflyBasePos[i * 3 + 2] = bz;
      this.pyreflyPhases[i] = Math.random() * Math.PI * 2;
      const c = palette[i % palette.length];
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.32,
      ...(this.particleTexture ? { map: this.particleTexture } : {}),
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.pyrefliesPoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.pyrefliesPoints);

    const emberCount = 110;
    const ePositions = new Float32Array(emberCount * 3);
    const eColors = new Float32Array(emberCount * 3);
    this.emberOrigins = new Float32Array(emberCount * 3);
    this.emberAges = new Float32Array(emberCount);
    const emberPalette = [
      new THREE.Color('#ffbf5e'),
      new THREE.Color('#fde047'),
      new THREE.Color('#fb923c')
    ];
    for (let i = 0; i < emberCount; i++) {
      let ox = 0;
      let oy = 0;
      let oz = 0;
      if (i < 24) {
        ox = (Math.random() - 0.5) * 0.55;
        oy = getTerrainHeight(0, 0) + 0.85;
        oz = (Math.random() - 0.5) * 0.55;
      } else if (i < 42) {
        ox = 5.2 + (Math.random() - 0.5) * 0.55;
        oy = getTerrainHeight(5.8, 1.45) + 0.9;
        oz = 1.45 + (Math.random() - 0.5) * 0.55;
      } else {
        // Golden twilight drifting air motes across the courtyard
        ox = (Math.random() - 0.5) * 20;
        oz = (Math.random() - 0.5) * 16;
        oy = getTerrainHeight(ox, oz) + 0.6 + Math.random() * 2.8;
      }
      this.emberOrigins[i * 3] = ox;
      this.emberOrigins[i * 3 + 1] = oy;
      this.emberOrigins[i * 3 + 2] = oz;
      const age = Math.random();
      this.emberAges[i] = age;
      ePositions[i * 3] = ox;
      ePositions[i * 3 + 1] = oy + age * 2.6;
      ePositions[i * 3 + 2] = oz;
      const c = emberPalette[i % emberPalette.length];
      eColors[i * 3] = c.r;
      eColors[i * 3 + 1] = c.g;
      eColors[i * 3 + 2] = c.b;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePositions, 3));
    eGeo.setAttribute('color', new THREE.BufferAttribute(eColors, 3));
    const eMat = new THREE.PointsMaterial({
      size: 0.17,
      vertexColors: true,
      ...(this.particleTexture ? { map: this.particleTexture } : {}),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.emberPoints = new THREE.Points(eGeo, eMat);
    this.scene.add(this.emberPoints);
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

    // Spawn new loot drops
    let spawnIdx = 0;
    for (const item of groundLoot) {
      if (this.lootVisuals.has(item.id)) continue;
      let bx = this.playerGroup.position.x;
      let bz = this.playerGroup.position.z;
      if (item.enemyId) {
        if (this.lastDeadMonsterPos) {
          bx = this.lastDeadMonsterPos.x;
          bz = this.lastDeadMonsterPos.z;
        } else {
          const fallbackSpawn = this.monsters.find((m) => m.enemyId === item.enemyId);
          if (fallbackSpawn) {
            bx = fallbackSpawn.curX;
            bz = fallbackSpawn.curZ;
          }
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
  ): ContextMenuAction | null {
    switch (interaction.type) {
      case 'combat': {
        const inst = interaction.spawnId ? this.monsterMap.get(interaction.spawnId) : undefined;
        const def = interaction.id ? getEnemyDef(interaction.id) : undefined;
        const enemyName = inst?.name ?? def?.name ?? interaction.name ?? 'Enemy';
        const enemyLvl = inst?.combatLevel ?? def?.combatLevel ?? 1;
        return {
          label: `Attack ${enemyName} (level-${enemyLvl})`,
          priority: 1,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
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
        return {
          label,
          priority: 2,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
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
        return {
          label: `${verb} ${name}`,
          priority: 3,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
      }
      case 'cooking':
      case 'smithing':
      case 'crafting': {
        const name = interaction.name ?? 'Station';
        return {
          label: `Use ${name}`,
          priority: 3,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
      }
      case 'shop': {
        const name = interaction.name ?? 'Shop';
        return {
          label: `Trade ${name}`,
          priority: 3,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
      }
      case 'npc': {
        const name = interaction.name ?? 'NPC';
        return {
          label: `Talk-to ${name}`,
          priority: 4,
          interaction,
          point,
          action: () => this.triggerInteraction(interaction, point)
        };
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

    // 1. Raycast ground mesh for 'Walk here'
    let groundPoint = new THREE.Vector3(0, 0, 0);
    const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (groundHits.length > 0) {
      groundPoint = groundHits[0].point.clone();
    } else {
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      this.raycaster.ray.intersectPlane(groundPlane, groundPoint);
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
      const actionEntry = this.buildActionForInteraction(interaction, point);
      if (actionEntry) {
        actions.push(actionEntry);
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
            const actionEntry = this.buildActionForInteraction(
              matchingInteractive.interaction,
              center
            );
            if (actionEntry) actions.push(actionEntry);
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
    header.textContent = 'Choose Option';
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
    const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      soundEffects.playUiClick();
      this.moveToPosition(pt.x, pt.z);
    }
  }

  private buildRouteWaypoints(destX: number, destZ: number): THREE.Vector3[] {
    let clampedX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, destX));
    let clampedZ = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, destZ));

    // Gently keep player out of the deep center of the courtyard pond or deep ocean (except docks!)
    const onDock = isOnCoastalDock(clampedX, clampedZ);
    if (!onDock && getTerrainHeight(clampedX, clampedZ) < -0.22) {
      if (clampedZ > 30) {
        // Clamp back onto shoreline edge or nearest main pier
        if (Math.abs(clampedX) <= 3.0) {
          clampedZ = Math.min(clampedZ, 52.0);
        } else {
          clampedZ = 33.2;
        }
      } else {
        const dx = clampedX - POND_CENTER_X;
        const dz = clampedZ - POND_CENTER_Z;
        const len = Math.hypot(dx, dz) || 1;
        clampedX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, POND_CENTER_X + (dx / len) * 4.05));
        clampedZ = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, POND_CENTER_Z + (dz / len) * 2.95));
      }
    }

    const waypoints: THREE.Vector3[] = [];
    const startX = this.playerGroup.position.x;
    const startZ = this.playerGroup.position.z;

    // Route through North Gatehouse arch (0, -8.6) if crossing north keep wall outside arch gap
    const crossesNorthWall =
      (startZ > NORTH_WALL_Z + 0.6 && clampedZ < NORTH_WALL_Z - 0.6) ||
      (startZ < NORTH_WALL_Z - 0.6 && clampedZ > NORTH_WALL_Z + 0.6);
    if (crossesNorthWall) {
      const t = (NORTH_WALL_Z - startZ) / (clampedZ - startZ);
      const crossX = startX + (clampedX - startX) * t;
      if (Math.abs(crossX) > GATE_ARCH_HALF_W && Math.abs(crossX) < 13.5) {
        const approachZ = startZ > NORTH_WALL_Z ? NORTH_WALL_Z + 1.6 : NORTH_WALL_Z - 1.6;
        const exitZ = startZ > NORTH_WALL_Z ? NORTH_WALL_Z - 1.6 : NORTH_WALL_Z + 1.6;
        waypoints.push(new THREE.Vector3(0, getTerrainHeight(0, approachZ), approachZ));
        waypoints.push(new THREE.Vector3(0, getTerrainHeight(0, exitZ), exitZ));
      }
    }

    // Route through South Keep exit archway (0, 10.6) if crossing south wall outside arch gap
    const crossesSouthWall =
      (startZ < SOUTH_WALL_Z - 0.6 && clampedZ > SOUTH_WALL_Z + 0.6) ||
      (startZ > SOUTH_WALL_Z + 0.6 && clampedZ < SOUTH_WALL_Z - 0.6);
    if (crossesSouthWall) {
      const t = (SOUTH_WALL_Z - startZ) / (clampedZ - startZ);
      const crossX = startX + (clampedX - startX) * t;
      if (Math.abs(crossX) > SOUTH_ARCH_HALF_W && Math.abs(crossX) < 13.0) {
        const approachZ = startZ < SOUTH_WALL_Z ? SOUTH_WALL_Z - 1.6 : SOUTH_WALL_Z + 1.6;
        const exitZ = startZ < SOUTH_WALL_Z ? SOUTH_WALL_Z + 1.6 : SOUTH_WALL_Z - 1.6;
        waypoints.push(new THREE.Vector3(0, getTerrainHeight(0, approachZ), approachZ));
        waypoints.push(new THREE.Vector3(0, getTerrainHeight(0, exitZ), exitZ));
      }
    }

    const finalY = isOnCoastalDock(clampedX, clampedZ)
      ? Math.max(0.24, getTerrainHeight(clampedX, clampedZ))
      : getTerrainHeight(clampedX, clampedZ);
    waypoints.push(new THREE.Vector3(clampedX, finalY, clampedZ));
    return waypoints;
  }

  public moveToPosition(x: number, z: number): void {
    const waypoints = this.buildRouteWaypoints(x, z);
    const finalDest = waypoints[waypoints.length - 1];
    this.moveWaypoints = waypoints.slice(1);
    this.playerTargetPos.copy(waypoints[0]);
    this.isPlayerWalking = true;
    this.pendingInteraction = null;
    this.pendingTargetSpawnId = null;
    this.targetedSpawnId = null;
    this.targetRing.visible = false;

    this.destRing.position.set(finalDest.x, finalDest.y + 0.05, finalDest.z);
    this.destRing.scale.set(0.18, 0.18, 0.18);
    this.destRing.visible = true;
    this.destRingTimer = 0;

    this.onInteract?.({
      type: 'move',
      targetPos: finalDest.clone()
    });
  }

  public setPlayerPosition(x: number, z: number): void {
    const cx = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, x));
    const cz = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, z));
    const y = isOnCoastalDock(cx, cz)
      ? Math.max(0.24, getTerrainHeight(cx, cz))
      : getTerrainHeight(cx, cz);
    this.isPlayerWalking = false;
    this.moveWaypoints = [];
    this.pendingInteraction = null;
    this.pendingTargetSpawnId = null;
    this.playerGroup.position.set(cx, y, cz);
    this.snapCameraImmediate();
  }

  private triggerInteraction(interaction: SceneInteraction, hitPoint: THREE.Vector3): void {
    if (interaction.type === 'combat' && interaction.spawnId) {
      const inst = this.monsterMap.get(interaction.spawnId);
      if (!inst || inst.isDead) return;
      this.targetedSpawnId = inst.spawnId;
      this.pendingTargetSpawnId = inst.spawnId;
      inst.aiState = 'chasing';
      this.targetRing.position.set(inst.curX, getTerrainHeight(inst.curX, inst.curZ) + 0.05, inst.curZ);
      this.targetRing.visible = true;

      const range = getWeaponRangeForStyle(this.currentCombatStyle);
      const dist = Math.hypot(this.playerGroup.position.x - inst.curX, this.playerGroup.position.z - inst.curZ);
      if (dist <= range) {
        this.isPlayerWalking = false;
        this.moveWaypoints = [];
        this.playerGroup.rotation.y = Math.atan2(
          inst.curX - this.playerGroup.position.x,
          inst.curZ - this.playerGroup.position.z
        );
        this.pendingInteraction = null;
        this.executeInteraction(interaction);
      } else {
        const waypoints = this.buildRouteWaypoints(inst.curX, inst.curZ);
        this.moveWaypoints = waypoints.slice(1);
        this.playerTargetPos.copy(waypoints[0]);
        this.isPlayerWalking = true;
        this.pendingInteraction = interaction;
      }
      return;
    }

    const gy = getTerrainHeight(hitPoint.x, hitPoint.z);
    this.destRing.position.set(hitPoint.x, Math.max(0.06, gy + 0.05), hitPoint.z);
    this.destRing.scale.set(0.2, 0.2, 0.2);
    this.destRing.visible = true;
    this.destRingTimer = 0;
    this.pendingTargetSpawnId = null;

    const dist = Math.hypot(
      this.playerGroup.position.x - hitPoint.x,
      this.playerGroup.position.z - hitPoint.z
    );
    const stopDist = interaction.type === 'loot' ? 1.4 : interaction.type === 'npc' ? 1.25 : 2.1;
    if (dist > stopDist) {
      const dir = new THREE.Vector3(
        hitPoint.x - this.playerGroup.position.x,
        0,
        hitPoint.z - this.playerGroup.position.z
      ).normalize();
      const offsetDist = interaction.type === 'loot' ? 0.5 : interaction.type === 'npc' ? 1.05 : 1.3;
      const targetX = hitPoint.x - dir.x * offsetDist;
      const targetZ = hitPoint.z - dir.z * offsetDist;
      const waypoints = this.buildRouteWaypoints(targetX, targetZ);
      this.moveWaypoints = waypoints.slice(1);
      this.playerTargetPos.copy(waypoints[0]);
      this.isPlayerWalking = true;
      this.pendingInteraction = interaction;
    } else {
      this.executeInteraction(interaction);
    }
  }

  private executeInteraction(interaction: SceneInteraction): void {
    this.onInteract?.(interaction);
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

  private spawnProjectile(kind: 'arrow' | 'spell', start: THREE.Vector3, end: THREE.Vector3): void {
    const group = new THREE.Group();
    if (kind === 'arrow') {
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.72, 5),
        new THREE.MeshBasicMaterial({ color: '#92400e' })
      );
      shaft.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.16, 5),
        new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.4;
      group.add(shaft, tip);
    } else {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.32, 12),
        new THREE.MeshBasicMaterial({
          color: '#c4b5fd',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78
        })
      );
      group.add(orb, halo);
    }

    const from = start.clone().add(new THREE.Vector3(0, 1.15, 0));
    const to = end.clone().add(new THREE.Vector3(0, 0.9, 0));
    group.position.copy(from);
    group.lookAt(to);
    this.scene.add(group);
    this.projectiles.push({
      mesh: group,
      start: from,
      end: to,
      elapsed: 0,
      duration: kind === 'arrow' ? 0.28 : 0.34,
      arcHeight: kind === 'arrow' ? 0.45 : 0.22
    });
  }

  private getTargetedMonster(): WorldMonsterInstance | null {
    if (!this.targetedSpawnId) return null;
    return this.monsterMap.get(this.targetedSpawnId) ?? null;
  }

  public syncState(state: GameState): void {
    this.currentCombatStyle = state.combatStyle;
    this.playerCombatLevel = calculateCombatLevel(state.skills);
    if (state.appearance) {
      applyPlayerAppearance(this.playerRig, state.appearance);
    }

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

      // Bind to matching monster spawn if not already targeted
      let target = this.getTargetedMonster();
      if (!target || target.enemyId !== task.enemyId) {
        target = this.monsters.find((m) => m.enemyId === task.enemyId) ?? null;
        this.targetedSpawnId = target?.spawnId ?? null;
      }

      const enemyHp = state.combat?.enemyHp ?? 0;
      const isDeadNow = enemyHp <= 0;
      if (target) {
        target.aiState = 'chasing';
        if (isDeadNow && this.lastWasCombatEnemyHp > 0) {
          this.lastDeadMonsterPos = { x: target.curX, z: target.curZ };
        }
        target.isDead = isDeadNow;
        if (!isDeadNow) {
          target.rig.root.visible = true;
          this.targetRing.visible = true;
          this.targetRing.position.set(
            target.curX,
            getTerrainHeight(target.curX, target.curZ) + 0.05,
            target.curZ
          );
          // Face each other during combat
          if (!this.isPlayerWalking) {
            this.playerGroup.rotation.y = Math.atan2(
              target.curX - this.playerGroup.position.x,
              target.curZ - this.playerGroup.position.z
            );
          }
          target.rig.root.rotation.y = Math.atan2(
            this.playerGroup.position.x - target.curX,
            this.playerGroup.position.z - target.curZ
          );
        } else {
          this.targetRing.visible = false;
          target.aiState = 'idle';
        }
      }
      this.lastWasCombatEnemyHp = enemyHp;
    } else {
      this.lastWasCombatEnemyHp = 0;
      for (const m of this.monsters) {
        if (m.isDead) {
          m.isDead = false;
          m.rig.root.visible = true;
          m.aiState = 'idle';
        }
      }
      if (!this.pendingTargetSpawnId) {
        this.targetedSpawnId = null;
        this.targetRing.visible = false;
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
        const we = state.worldEnemies ? (state.worldEnemies[m.spawnId] ?? state.worldEnemies[m.enemyId]) : null;
        return we && we.currentHp > 0 && we.currentHp < we.maxHp;
      });
      if (candidate) {
        const we = state.worldEnemies ? (state.worldEnemies[candidate.spawnId] ?? state.worldEnemies[candidate.enemyId]) : null;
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

    if (this.fallbackEl) {
      const sub = this.fallbackEl.querySelector('[data-role="fallback-activity"]');
      if (sub) sub.textContent = label;
    }
  }

  private handleGameEvent(evt: GameEvent, state: GameState): void {
    const isRanged =
      state.combatStyle === 'ranged_accurate' || state.combatStyle === 'longrange';
    const isMagic = state.combatStyle === 'magic_autocast';
    const target = this.getTargetedMonster();
    const targetPos = target ? target.rig.root.position : this.playerGroup.position.clone().add(new THREE.Vector3(1.5, 0, 0));

    if (evt.kind === 'combat') {
      const hitMatch = evt.message.match(/You hit (.+?) for (\d+)/);
      if (hitMatch) {
        const dmg = Number(hitMatch[2]);
        this.playerAttackPulse = 1.0;
        this.hitsplatMgr.spawnHitsplat(targetPos, dmg, true);
        if (isRanged) {
          this.spawnProjectile('arrow', this.playerGroup.position, targetPos);
          soundEffects.playBowShoot();
        } else if (isMagic) {
          this.spawnProjectile('spell', this.playerGroup.position, targetPos);
          soundEffects.playSpellCast();
        } else {
          soundEffects.playCombatSwing();
          soundEffects.playCombatHit();
        }
        return;
      }

      if (evt.message.includes('You miss')) {
        this.playerAttackPulse = 1.0;
        this.hitsplatMgr.spawnHitsplat(targetPos, 'MISS', false);
        if (isRanged) {
          this.spawnProjectile('arrow', this.playerGroup.position, targetPos);
          soundEffects.playBowShoot();
        } else if (isMagic) {
          this.spawnProjectile('spell', this.playerGroup.position, targetPos);
          soundEffects.playSpellCast();
        } else {
          soundEffects.playCombatSwing();
          soundEffects.playCombatMiss();
        }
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
          attacker.attackPulse = 1.0;
          const def = getEnemyDef(attacker.enemyId);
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
      if (evt.message.includes('leveled up to')) {
        soundEffects.playLevelUpFanfare();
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

  public render(deltaMs: number): void {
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
    this.oceanWaterMesh?.update(dt);
    this.hitsplatMgr.update(dt);

    // Decay attack pulses
    this.playerAttackPulse = Math.max(0, this.playerAttackPulse - dt * 2.8);

    // Player Movement with Gatehouse Waypoints & Dynamic Weapon Range Stop
    if (this.isPlayerWalking) {
      if (this.pendingInteraction?.type === 'combat' && this.pendingTargetSpawnId) {
        const tgt = this.monsterMap.get(this.pendingTargetSpawnId);
        if (tgt && !tgt.isDead) {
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
        this.playerGroup.position.x += (dx / dist) * step;
        this.playerGroup.position.z += (dz / dist) * step;
        this.walkTime += dt * (this.runEnabled ? 11.5 : 7.0);
        const px = this.playerGroup.position.x;
        const pz = this.playerGroup.position.z;
        this.playerGroup.position.y = isOnCoastalDock(px, pz)
          ? Math.max(0.24, getTerrainHeight(px, pz))
          : getTerrainHeight(px, pz);
      } else if (this.moveWaypoints.length > 0) {
        const nextWp = this.moveWaypoints.shift()!;
        this.playerTargetPos.copy(nextWp);
      } else {
        this.isPlayerWalking = false;
        const px = this.playerGroup.position.x;
        const pz = this.playerGroup.position.z;
        this.playerGroup.position.y = isOnCoastalDock(px, pz)
          ? Math.max(0.24, getTerrainHeight(px, pz))
          : getTerrainHeight(px, pz);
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
      this.playerGroup.position.y = isOnCoastalDock(px, pz)
        ? Math.max(0.24, getTerrainHeight(px, pz))
        : getTerrainHeight(px, pz);
    }

    const gatherPulse =
      !this.isPlayerWalking &&
      this.currentStationKey !== 'idle' &&
      this.currentStationKey !== 'combat'
        ? this.animTime * 5.2
        : 0;

    animatePlayer(this.playerRig, {
      dt,
      time: this.animTime,
      isWalking: this.isPlayerWalking,
      walkPhase: this.walkTime,
      combatStyle: this.currentCombatStyle,
      attackPulse: this.playerAttackPulse,
      gatherPulse
    });

    // NPC breathing animations
    for (const npc of this.npcRigs) {
      animateNpc(npc, this.animTime);
    }

    // Roaming Monster AI, Animations & Target Ring Tracking
    for (const m of this.monsters) {
      m.attackPulse = Math.max(0, m.attackPulse - dt * 2.8);
      const isMyTarget = this.targetedSpawnId === m.spawnId;

      if (m.isDead) {
        m.aiState = 'idle';
        if (m.rig.root.visible) m.rig.root.visible = false;
        animateMonster(m.rig, {
          time: this.animTime,
          isMoving: false,
          movePhase: m.movePhase,
          attackPulse: m.attackPulse,
          isDead: true
        });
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
          // Actively chase player across navigable terrain
          const playerPos = this.playerGroup.position;
          const dx = playerPos.x - m.curX;
          const dz = playerPos.z - m.curZ;
          const distToPlayer = Math.hypot(dx, dz);
          const enemyDef = getEnemyDef(m.enemyId);
          const isRangedOrMagic =
            enemyDef?.attackCategory === 'ranged' || enemyDef?.attackCategory === 'magic';
          const attackRange = isRangedOrMagic ? 6.5 : 1.9;
          const inAttackRange = distToPlayer <= attackRange;

          const pursuitKey = `true:${inAttackRange}`;
          if (this.lastPursuitSync.get(m.spawnId) !== pursuitKey) {
            this.lastPursuitSync.set(m.spawnId, pursuitKey);
            this.onEnemyPursuitChange?.(m.spawnId, m.enemyId, true, inAttackRange);
          }

          if (distToPlayer > 1.45) {
            const chaseSpeed = Math.max(3.4, Math.min(3.9, 3.4 + m.speed * 0.45));
            const step = Math.min(distToPlayer - 1.4, chaseSpeed * dt);
            let nextX = m.curX + (dx / distToPlayer) * step;
            let nextZ = m.curZ + (dz / distToPlayer) * step;

            // Navigable terrain: avoid deep pond basin and deep ocean (unless on dock)
            if (!isOnCoastalDock(nextX, nextZ) && getTerrainHeight(nextX, nextZ) < -0.22) {
              if (nextZ > 30) {
                nextZ = Math.min(nextZ, 33.2);
              } else {
                const pdx = nextX - POND_CENTER_X;
                const pdz = nextZ - POND_CENTER_Z;
                const plen = Math.hypot(pdx, pdz) || 1;
                nextX = POND_CENTER_X + (pdx / plen) * 4.1;
                nextZ = POND_CENTER_Z + (pdz / plen) * 3.0;
              }
            }

            nextX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, nextX));
            nextZ = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, nextZ));

            m.curX = nextX;
            m.curZ = nextZ;
            const my = isOnCoastalDock(nextX, nextZ)
              ? Math.max(0.24, getTerrainHeight(nextX, nextZ))
              : getTerrainHeight(nextX, nextZ);
            m.rig.root.position.set(nextX, my, nextZ);
            m.rig.root.rotation.y = Math.atan2(dx, dz);
            m.movePhase += dt * (chaseSpeed * 2.8);
          } else {
            // Reached attack range: face player, stationary attack stance
            m.rig.root.rotation.y = Math.atan2(dx, dz);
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
          m.rig.root.position.set(m.homeX, getTerrainHeight(m.homeX, m.homeZ), m.homeZ);
          m.aiState = 'idle';
        } else {
          const returnSpeed = 2.0;
          const step = Math.min(distToHome, returnSpeed * dt);
          let nextX = m.curX + (dx / distToHome) * step;
          let nextZ = m.curZ + (dz / distToHome) * step;

          if (!isOnCoastalDock(nextX, nextZ) && getTerrainHeight(nextX, nextZ) < -0.22) {
            if (nextZ > 30) {
              nextZ = Math.min(nextZ, 33.2);
            } else {
              const pdx = nextX - POND_CENTER_X;
              const pdz = nextZ - POND_CENTER_Z;
              const plen = Math.hypot(pdx, pdz) || 1;
              nextX = POND_CENTER_X + (pdx / plen) * 4.1;
              nextZ = POND_CENTER_Z + (pdz / plen) * 3.0;
            }
          }

          nextX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, nextX));
          nextZ = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, nextZ));

          m.curX = nextX;
          m.curZ = nextZ;
          m.rig.root.position.set(nextX, getTerrainHeight(nextX, nextZ), nextZ);
          m.rig.root.rotation.y = Math.atan2(dx, dz);
          m.movePhase += dt * (returnSpeed * 2.5);
        }
      } else {
        // Ambient idle patrol wander
        const ang = this.animTime * m.speed + m.phase;
        const nx = m.homeX + Math.cos(ang) * m.radius;
        const nz = m.homeZ + Math.sin(ang * 0.9) * (m.radius * 0.72);
        const nextX = m.homeX + Math.cos(ang + 0.08) * m.radius;
        const nextZ = m.homeZ + Math.sin((ang + 0.08) * 0.9) * (m.radius * 0.72);
        m.curX = nx;
        m.curZ = nz;
        m.rig.root.position.set(nx, getTerrainHeight(nx, nz), nz);
        m.rig.root.rotation.y = Math.atan2(nextX - nx, nextZ - nz);
        m.movePhase += dt * (m.speed * 7.5);
      }

      const isMoving =
        m.aiState === 'returning' ||
        (m.aiState === 'chasing' &&
          Math.hypot(this.playerGroup.position.x - m.curX, this.playerGroup.position.z - m.curZ) > 1.45) ||
        m.aiState === 'idle';

      animateMonster(m.rig, {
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
    }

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
    this.orbitPitch += (this.targetPitch - this.orbitPitch) * orbitDamp;
    this.orbitDistance = Math.max(
      MIN_CAMERA_DISTANCE,
      Math.min(
        MAX_CAMERA_DISTANCE,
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

    if (this.pyrefliesPoints && this.pyreflyBasePos && this.pyreflyPhases) {
      const attr = this.pyrefliesPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const ph = this.pyreflyPhases[i];
        const bx = this.pyreflyBasePos[i * 3];
        const by = this.pyreflyBasePos[i * 3 + 1];
        const bz = this.pyreflyBasePos[i * 3 + 2];
        attr.setXYZ(
          i,
          bx + Math.sin(this.animTime * 0.7 + ph) * 0.34,
          by + Math.sin(this.animTime * 0.95 + ph * 1.4) * 0.28,
          bz + Math.cos(this.animTime * 0.65 + ph) * 0.34
        );
      }
      attr.needsUpdate = true;
    }

    if (this.emberPoints && this.emberOrigins && this.emberAges) {
      const attr = this.emberPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        this.emberAges[i] = (this.emberAges[i] + dt * (0.45 + (i % 5) * 0.08)) % 1.0;
        const a = this.emberAges[i];
        const ox = this.emberOrigins[i * 3];
        const oy = this.emberOrigins[i * 3 + 1];
        const oz = this.emberOrigins[i * 3 + 2];
        attr.setXYZ(
          i,
          ox + Math.sin(this.animTime * 4.0 + i) * (0.12 + a * 0.22),
          oy + a * 3.2,
          oz + Math.cos(this.animTime * 3.5 + i) * (0.12 + a * 0.18)
        );
      }
      attr.needsUpdate = true;
    }

    const activeProj: ProjectileAnim[] = [];
    for (const proj of this.projectiles) {
      proj.elapsed += dt;
      const t = proj.elapsed / proj.duration;
      if (t >= 1) {
        this.scene.remove(proj.mesh);
        proj.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
        continue;
      }
      const pos = new THREE.Vector3().lerpVectors(proj.start, proj.end, t);
      pos.y += Math.sin(t * Math.PI) * proj.arcHeight;
      proj.mesh.position.copy(pos);
      activeProj.push(proj);
    }
    this.projectiles = activeProj;

    if (this.composer) {
      try {
        this.composer.render();
        return;
      } catch {
        this.composer = null;
      }
    }
    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public resize(): void {
    const width = this.container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = this.container.clientHeight || DEFAULT_STAGE_HEIGHT;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(width, height, false);
    }
    if (this.composer) {
      try {
        this.composer.setSize(width, height);
      } catch {
        // Ignore composer resize error in mock context
      }
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.hitsplatMgr.dispose();
    this.waterMesh?.disposeWater();
    this.textures.dispose();
    this.particleTexture?.dispose();
    this.particleTexture = null;
    if (this.tagSprite) {
      this.scene.remove(this.tagSprite);
      this.tagSprite.material.dispose();
      this.tagTexture?.dispose();
      this.tagSprite = null;
    }
    if (this.grassMesh) {
      this.scene.remove(this.grassMesh);
      this.grassMesh.geometry.dispose();
      (this.grassMesh.material as THREE.Material).dispose();
      this.grassMesh = null;
    }
    for (const vis of this.lootVisuals.values()) {
      this.scene.remove(vis.mesh);
    }
    this.lootVisuals.clear();
    for (const proj of this.projectiles) {
      this.scene.remove(proj.mesh);
      proj.mesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    }
    this.projectiles = [];
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // Older composer version may lack dispose
      }
      this.composer = null;
    }
    if (this.renderer) {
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
