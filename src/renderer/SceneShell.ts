import * as THREE from 'three';
import { soundEffects } from '../audio/SoundEffects';
import { getEnemyDef } from '../data/enemiesData';
import { QUESTS_DATA } from '../data/questsData';
import { getCraftingRecipeDef, getGatheringNodeDef } from '../data/skillsData';
import { GameEvent, GameState } from '../engine/types';
import { HitsplatManager } from './HitsplatManager';
import { WaterMesh, createWaterMesh } from './WaterShader';

export const DEFAULT_STAGE_WIDTH = 844;
export const DEFAULT_STAGE_HEIGHT = 390;
export const DEFAULT_ASPECT = DEFAULT_STAGE_WIDTH / DEFAULT_STAGE_HEIGHT;

const FOG_COLOR_HEX = '#281e2d';
const FOG_DENSITY = 0.022;
const POND_CENTER_X = -6.2;
const POND_CENTER_Z = 4.4;
const SUN_DIR = new THREE.Vector3(14, 11, 8).normalize();
const MOON_DIR = new THREE.Vector3(-0.24, 0.115, -0.964).normalize();

export interface SceneInteraction {
  type: 'gathering' | 'combat' | 'cooking' | 'smithing' | 'crafting' | 'npc' | 'shop' | 'move';
  id?: string;
  name?: string;
  targetPos?: THREE.Vector3;
}

export interface SceneShellOptions {
  onHoverChange?: (label: string | null) => void;
}

export interface ScreenTargetInfo {
  type: string;
  id?: string;
  name?: string;
  x: number;
  y: number;
  inBounds: boolean;
}

export interface CameraStateInfo {
  yaw: number;
  pitch: number;
  distance: number;
  playerX: number;
  playerZ: number;
}

interface StationFocus {
  lookAt: THREE.Vector3;
  playerPos: THREE.Vector3;
  yaw: number;
  pitch: number;
  distance: number;
}

const STATIONS: Record<string, StationFocus> = {
  idle: {
    lookAt: new THREE.Vector3(-0.1, 1.55, -0.5),
    playerPos: new THREE.Vector3(0.2, 0, 2.2),
    yaw: 0.06,
    pitch: 0.24,
    distance: 16.5
  },
  combat: {
    lookAt: new THREE.Vector3(1.1, 1.0, -0.4),
    playerPos: new THREE.Vector3(0.5, 0, -0.2),
    yaw: 0.25,
    pitch: 0.34,
    distance: 9.2
  },
  woodcutting: {
    lookAt: new THREE.Vector3(-4.6, 1.3, -1.6),
    playerPos: new THREE.Vector3(-3.3, 0, -0.9),
    yaw: -0.58,
    pitch: 0.45,
    distance: 8.0
  },
  mining: {
    lookAt: new THREE.Vector3(5.2, 0.9, -2.4),
    playerPos: new THREE.Vector3(3.9, 0, -1.4),
    yaw: 0.66,
    pitch: 0.46,
    distance: 8.0
  },
  fishing: {
    lookAt: new THREE.Vector3(-4.6, 0.4, 3.6),
    playerPos: new THREE.Vector3(-2.6, 0, 3.1),
    yaw: -0.45,
    pitch: 0.41,
    distance: 8.4
  },
  cooking: {
    lookAt: new THREE.Vector3(0.0, 0.85, 0.0),
    playerPos: new THREE.Vector3(-1.1, 0, 0.9),
    yaw: 0.22,
    pitch: 0.45,
    distance: 7.4
  },
  smithing: {
    lookAt: new THREE.Vector3(4.2, 0.95, 1.4),
    playerPos: new THREE.Vector3(2.9, 0, 1.7),
    yaw: 0.56,
    pitch: 0.44,
    distance: 7.6
  },
  crafting: {
    lookAt: new THREE.Vector3(-5.6, 1.0, -4.1),
    playerPos: new THREE.Vector3(-4.6, 0, -3.2),
    yaw: -0.52,
    pitch: 0.44,
    distance: 7.8
  }
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic sculpted terrain height shared across terrain vertices,
 * grounded props, NPCs, markers, and moving actors.
 */
export function getTerrainHeight(x: number, z: number): number {
  let y = 0;

  // 1. Sunken pond basin centered at (-6.2, 4.4)
  const pd = Math.hypot((x - POND_CENTER_X) / 3.9, (z - POND_CENTER_Z) / 2.85);
  if (pd < 1.28) {
    const basin = 1 - smoothstep(0.45, 1.22, pd);
    y -= basin * 0.46;
  }

  // 2. Whisperwood Grove mossy knoll (west, behind pond)
  const groveDist = Math.hypot((x + 6.9) / 4.2, (z + 2.2) / 3.2);
  if (groveDist < 1.15) {
    y += (1 - smoothstep(0.2, 1.15, groveDist)) * 0.34;
  }

  // 3. Oakhaven Quarry stepped rocky terrace (east)
  const quarryDist = Math.hypot((x - 7.1) / 4.2, (z + 3.0) / 3.4);
  if (quarryDist < 1.2) {
    const raw = (1 - smoothstep(0.2, 1.2, quarryDist)) * 0.52;
    const terrace = Math.floor(raw * 3.5) / 3.5;
    y += raw * 0.55 + terrace * 0.45;
  }

  // 4. Keep central cobbled plaza and radial stone walkways level
  const plazaDist = Math.hypot(x, z);
  const onPlaza = 1 - smoothstep(2.4, 3.8, plazaDist);
  const onNSPath = (1 - smoothstep(1.0, 1.9, Math.abs(x))) * (z < 6.8 && z > -8.2 ? 1 : 0);
  const onEWPath = (1 - smoothstep(0.95, 1.75, Math.abs(z - 0.5))) * (Math.abs(x) < 4.4 ? 1 : 0);
  const flatten = Math.max(onPlaza, onNSPath * 0.85, onEWPath * 0.75);
  y *= 1 - flatten * 0.92;

  // Keep Guildhall footprint smooth so plinth sits cleanly
  const guildDist = Math.hypot((x + 8.4) / 2.8, (z + 5.4) / 2.2);
  if (guildDist < 1.25 && pd > 1.25) {
    const gf = 1 - smoothstep(0.65, 1.25, guildDist);
    y = y * (1 - gf) + 0.14 * gf;
  }

  // 5. Dramatic encircling outer low-poly hills & crags dissolving into FogExp2
  const edgeX = Math.max(0, Math.abs(x) - 13.2);
  const edgeZ = Math.max(0, Math.abs(z) - 9.6);
  const edge = Math.hypot(edgeX, edgeZ);
  if (edge > 0) {
    const ramp = smoothstep(0, 7.2, edge);
    const ridge =
      0.72 +
      0.28 * Math.sin(x * 0.37 + z * 0.23) +
      0.18 * Math.cos(x * 0.62 - z * 0.51) +
      0.12 * Math.sin(Math.hypot(x, z) * 0.45);
    const northBoost = z < -9.2 ? 1.15 : 1.0;
    // Scenic ridge saddle behind Gatehouse/NW gap so the crescent moon sits framed above keep walls
    const moonGap = z < -9.0 ? 1 - 0.56 * Math.exp(-Math.pow((x + 2.2) / 5.5, 2)) : 1.0;
    y += ramp * (2.6 + ridge * 2.8) * northBoost * moonGap;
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
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  uniform vec3 uMoonDir;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Three-stop twilight gradient: warm amber-rose horizon -> dusky amethyst -> deep indigo zenith
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
    col = mix(col, uZenithColor, smoothstep(0.24, 0.88, h));

    // Warm golden sunset horizon bloom toward sun side
    float sunAlign = max(0.0, dot(dir, normalize(uSunDir)));
    float sunsetBand = pow(1.0 - h, 3.0) * pow(sunAlign, 2.2);
    col += uSunGlowColor * sunsetBand * 0.48;

    // Stylized glowing crescent moon & soft twilight halo opposite sun
    vec3 mDir = normalize(uMoonDir);
    float moonDot = dot(dir, mDir);
    float halo = pow(max(0.0, moonDot), 28.0) * 0.28 + pow(max(0.0, moonDot), 6.0) * 0.09;
    col += vec3(0.55, 0.68, 0.96) * halo;

    float disc = smoothstep(0.9966, 0.9974, moonDot);
    float cutDot = dot(dir, normalize(mDir + vec3(0.032, 0.022, 0.0)));
    float shadowMask = 1.0 - smoothstep(0.9968, 0.9976, cutDot);
    float crescent = clamp(disc * shadowMask, 0.0, 1.0);
    col = mix(col, vec3(0.92, 0.95, 1.0), crescent * 0.95);

    // Subtle twilight star pinpoints high in zenith
    float starCell = sin(dir.x * 185.0) * sin(dir.y * 213.0) * sin(dir.z * 197.0);
    float starMask = smoothstep(0.985, 0.996, starCell) * smoothstep(0.28, 0.72, h);
    col += vec3(0.85, 0.9, 1.0) * starMask * 0.55;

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

function createSoftParticleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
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
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.75)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  } catch {
    return null;
  }
}

interface PatrolProxy {
  enemyId: string;
  group: THREE.Group;
  homeX: number;
  homeZ: number;
  radius: number;
  speed: number;
  phase: number;
  tailOrClub?: THREE.Object3D;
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

export class SceneShell {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly hasWebGL: boolean;
  public onInteract?: (interaction: SceneInteraction) => void;
  public onHoverChange?: (label: string | null) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private fallbackEl: HTMLElement | null = null;
  private hitsplatMgr: HitsplatManager;
  private waterMesh: WaterMesh | null = null;

  // Scene entities
  private playerGroup!: THREE.Group;
  private swordGroup!: THREE.Group;
  private swordMesh!: THREE.Mesh;
  private shieldMesh!: THREE.Mesh;
  private enemyGroup!: THREE.Group;
  private activeRatRig!: THREE.Group;
  private activeGoblinRig!: THREE.Group;
  private activeHumanoidRig!: THREE.Group;
  private activeRatTail!: THREE.Mesh;
  private activeGoblinClub!: THREE.Mesh;
  private enemyBodyMat!: THREE.MeshStandardMaterial;
  private enemyWeaponMesh!: THREE.Mesh;
  private activeEnemyId = 'field_rat';
  private patrolProxies: PatrolProxy[] = [];
  private questMarkers: QuestMarkerEntry[] = [];
  private rippleRings: THREE.Mesh[] = [];
  private projectiles: ProjectileAnim[] = [];

  // Dynamic lights & emissives
  private hearthLight!: THREE.PointLight;
  private forgeLight!: THREE.PointLight;
  private gateTorchLight!: THREE.PointLight;
  private sideTorchLights: THREE.PointLight[] = [];
  private guildWindowLight!: THREE.PointLight;
  private dockLanternLight!: THREE.PointLight;
  private shrineCrystalLight!: THREE.PointLight;
  private flameMesh!: THREE.Mesh;
  private torchFlames: THREE.Mesh[] = [];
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

  // Tap-to-move destination marker
  private destRing!: THREE.Mesh;
  private destRingTimer = 999;

  // Orbital Follow Camera State
  private orbitYaw = STATIONS.idle.yaw;
  private orbitPitch = STATIONS.idle.pitch;
  private orbitDistance = STATIONS.idle.distance;
  private currentLookAt = STATIONS.idle.lookAt.clone();
  private targetLookAt = STATIONS.idle.lookAt.clone();
  private isPointerDown = false;
  private isDragging = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastUserOrbitTime = 0;

  // Player Navigation & Movement
  private isPlayerWalking = false;
  private playerTargetPos = STATIONS.idle.playerPos.clone();
  private pendingInteraction: SceneInteraction | null = null;
  private walkTime = 0;

  // Station & Animation State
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
    this.scene = new THREE.Scene();

    // Twilight sky & exponential distance fog (FFX / Twilight Princess mood)
    this.scene.background = new THREE.Color(FOG_COLOR_HEX);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR_HEX, FOG_DENSITY);

    const width = container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = container.clientHeight || DEFAULT_STAGE_HEIGHT;
    const aspect = height > 0 ? width / height : DEFAULT_ASPECT;

    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 140);
    const initialCam = this.computeOrbitCameraPos(
      STATIONS.idle.lookAt,
      STATIONS.idle.yaw,
      STATIONS.idle.pitch,
      STATIONS.idle.distance
    );
    this.camera.position.copy(initialCam);
    this.camera.lookAt(STATIONS.idle.lookAt);

    // Warm-vs-Twilight Lighting Architecture (lush enchanted FFX/TP dusk)
    const hemi = new THREE.HemisphereLight('#96b2e6', '#4a3b49', 1.28);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffd79c', 1.95);
    sun.position.copy(SUN_DIR).multiplyScalar(26);
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight('#83a8ff', 0.95);
    rimLight.position.set(-14, 11, -12);
    this.scene.add(rimLight);

    // Dynamic flickering point lights
    this.hearthLight = new THREE.PointLight('#ff9b42', 3.4, 15);
    this.hearthLight.position.set(0, 1.55, 0);
    this.scene.add(this.hearthLight);

    this.forgeLight = new THREE.PointLight('#ff6a22', 3.3, 13);
    this.forgeLight.position.set(4.8, 1.45, 1.45);
    this.scene.add(this.forgeLight);

    this.gateTorchLight = new THREE.PointLight('#ff953d', 3.0, 13);
    this.gateTorchLight.position.set(0, 2.75, -6.25);
    this.scene.add(this.gateTorchLight);

    this.guildWindowLight = new THREE.PointLight('#ffaa42', 2.4, 10.5);
    this.guildWindowLight.position.set(-6.3, 1.85, -4.5);
    this.scene.add(this.guildWindowLight);

    this.dockLanternLight = new THREE.PointLight('#f0c476', 2.5, 10.0);
    this.dockLanternLight.position.set(-1.7, 1.65, 3.0);
    this.scene.add(this.dockLanternLight);

    this.shrineCrystalLight = new THREE.PointLight('#5ce1ff', 2.85, 11.0);
    this.shrineCrystalLight.position.set(0, 1.85, 6.4);
    this.scene.add(this.shrineCrystalLight);

    this.hitsplatMgr = new HitsplatManager(this.scene);

    this.buildSkyDome();
    this.buildWorld();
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
          this.renderer.toneMappingExposure = 1.32;
        } catch {
          // Safe fallback if mock renderer omits toneMapping
        }
        this.renderer.domElement.className = 'scene-canvas';
        this.renderer.domElement.style.cursor = 'grab';
        this.container.appendChild(this.renderer.domElement);
        this.bindPointerEvents(this.renderer.domElement);
      } catch {
        this.renderer = null;
        this.mountFallback();
      }
    } else {
      this.mountFallback();
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }
  }

  public getTerrainHeight(x: number, z: number): number {
    return getTerrainHeight(x, z);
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
    const skyGeo = new THREE.SphereGeometry(68, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#191b3b') },
        uMidColor: { value: new THREE.Color('#37274a') },
        uHorizonColor: { value: new THREE.Color('#8a4b52') },
        uSunDir: { value: SUN_DIR.clone() },
        uSunGlowColor: { value: new THREE.Color('#ffc27a') },
        uMoonDir: { value: MOON_DIR.clone() }
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);
  }

  private buildSculptedTerrain(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(46, 40, 48, 42);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tmpColor = new THREE.Color();

    const cCobble = new THREE.Color('#7e7163');
    const cCobbleAlt = new THREE.Color('#685c4f');
    const cSand = new THREE.Color('#857054');
    const cPondBed = new THREE.Color('#36444e');
    const cGrove = new THREE.Color('#4e7a3b');
    const cGroveLight = new THREE.Color('#648f43');
    const cQuarry = new THREE.Color('#6a645d');
    const cSlate = new THREE.Color('#56586e');
    const cPeak = new THREE.Color('#807f99');
    const cMeadow = new THREE.Color('#546c3c');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const pd = Math.hypot((x - POND_CENTER_X) / 3.9, (z - POND_CENTER_Z) / 2.85);
      const plazaDist = Math.hypot(x, z);
      const onPath =
        plazaDist < 3.1 ||
        (Math.abs(x) < 1.55 && z > -8.2 && z < 6.8) ||
        (Math.abs(z - 0.5) < 1.3 && Math.abs(x) < 4.5);

      const noise = (Math.sin(x * 1.9 + z * 1.3) + Math.cos(x * 0.8 - z * 2.1)) * 0.25 + 0.5;

      if (y > 1.2) {
        const rockMix = smoothstep(1.2, 5.8, y);
        tmpColor.copy(cSlate).lerp(cPeak, rockMix * 0.75 + noise * 0.25);
      } else if (y < -0.14 || pd < 1.05) {
        const shoreMix = smoothstep(-0.46, 0.0, y);
        tmpColor.copy(cPondBed).lerp(cSand, shoreMix);
      } else if (pd < 1.26) {
        tmpColor.copy(cSand).lerp(cMeadow, smoothstep(1.05, 1.26, pd));
      } else if (onPath) {
        tmpColor.copy(cCobbleAlt).lerp(cCobble, noise);
      } else if (x < -1.8 && z < 2.1) {
        tmpColor.copy(cGrove).lerp(cGroveLight, noise);
      } else if (x > 2.6 && z < 0.8) {
        tmpColor.copy(cQuarry).lerp(cSlate, smoothstep(0.05, 0.5, y) * 0.65);
      } else {
        tmpColor.copy(cMeadow).lerp(cGrove, noise * 0.45);
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.92,
      metalness: 0.04
    });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.name = 'terrain';
    return mesh;
  }

  private buildWorld(): void {
    // Shared stylized materials
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#534b46', roughness: 0.92, flatShading: true });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#756a60', roughness: 0.86, flatShading: true });
    const plasterMat = new THREE.MeshStandardMaterial({ color: '#dfd0b6', roughness: 0.84 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#785132', roughness: 0.82, flatShading: true });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#452d1c', roughness: 0.88, flatShading: true });
    const roofSlateMat = new THREE.MeshStandardMaterial({ color: '#494158', roughness: 0.8, flatShading: true });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#33592d', roughness: 0.83, flatShading: true });
    const oakLeafMat = new THREE.MeshStandardMaterial({ color: '#5c8239', roughness: 0.82, flatShading: true });
    const willowMat = new THREE.MeshStandardMaterial({ color: '#68844b', roughness: 0.86, flatShading: true });
    const yewMat = new THREE.MeshStandardMaterial({ color: '#274231', roughness: 0.84, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.72, roughness: 0.34 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#adb5bf', metalness: 0.82, roughness: 0.28 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2a2d34', metalness: 0.78, roughness: 0.42 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ff9a3c',
      emissive: '#e04f0a',
      emissiveIntensity: 1.4,
      roughness: 0.35
    });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffd080',
      emissive: '#ff9e2c',
      emissiveIntensity: 1.35,
      roughness: 0.28
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#5be0ff',
      emissive: '#0284c7',
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.35,
      flatShading: true
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#06b6d4',
      emissiveIntensity: 1.25,
      roughness: 0.25
    });

    // 1. Sculpted Low-Poly Terrain
    this.groundMesh = this.buildSculptedTerrain();
    this.scene.add(this.groundMesh);

    // Subtle stepping stone ring around plaza hearth
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 6), stoneMat);
      slab.position.set(Math.cos(a) * 2.1, getTerrainHeight(Math.cos(a) * 2.1, Math.sin(a) * 2.1) + 0.02, Math.sin(a) * 2.1);
      slab.rotation.y = a;
      this.scene.add(slab);
    }

    // 2. Keep Walls, Watchtowers & Upgraded Gatehouse (North)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26.4, 4.0, 1.4), darkStoneMat);
    backWall.position.set(0, 1.9, -8.6);
    this.scene.add(backWall);

    for (let x = -11.5; x <= 11.5; x += 2.3) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.55), stoneMat);
      merlon.position.set(x, 4.35, -8.6);
      this.scene.add(merlon);
    }

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.3, 18.2), darkStoneMat);
    leftWall.position.set(-12.4, 1.55, -0.4);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.3, 18.2), darkStoneMat);
    rightWall.position.set(12.4, 1.55, -0.4);
    this.scene.add(leftWall, rightWall);

    // Side wall crenellations, stone buttresses, corner pillars & warm courtyard torches
    for (const side of [-1, 1]) {
      const wx = side * 12.4;
      for (let wz = -6.6; wz <= 7.8; wz += 2.4) {
        const sMerlon = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 1.15), stoneMat);
        sMerlon.position.set(wx, 3.55, wz);
        this.scene.add(sMerlon);
      }
      for (const bz of [-4.2, 0.4, 4.8]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.0, 0.9), stoneMat);
        buttress.position.set(wx - side * 0.85, 1.4, bz);
        this.scene.add(buttress);
      }
      // South corner wall pillars
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 4.4, 8), stoneMat);
      pillar.position.set(wx, 2.1, 8.4);
      const pCap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.4, 8), roofSlateMat);
      pCap.position.set(wx, 4.95, 8.4);
      this.scene.add(pillar, pCap);

      // Wall torches on inner rampart face
      for (const tz of [-3.6, 1.6]) {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.12), ironMat);
        brk.position.set(wx - side * 0.88, 2.25, tz);
        const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 6), darkWoodMat);
        hdl.position.set(wx - side * 1.02, 2.4, tz);
        const flm = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 6), flameMat);
        flm.position.set(wx - side * 1.02, 2.75, tz);
        this.torchFlames.push(flm);
        this.scene.add(brk, hdl, flm);
      }
      const sLight = new THREE.PointLight('#ff9a40', 1.6, 9.5);
      sLight.position.set(wx - side * 1.5, 2.6, -1.0);
      this.sideTorchLights.push(sLight);
      this.scene.add(sLight);
    }

    const makeTower = (x: number, z: number) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.9, 6.2, 10), stoneMat);
      base.position.set(x, 2.9, z);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.72, 0.45, 10), darkStoneMat);
      collar.position.set(x, 5.95, z);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.8, 10), roofSlateMat);
      roof.position.set(x, 7.55, z);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.16), windowGlowMat);
      slit.position.set(x, 4.1, z + 1.66);
      this.scene.add(base, collar, roof, slit);
    };
    makeTower(-12.2, -8.6);
    makeTower(12.2, -8.6);

    // Gatehouse with iron portcullis & twin flickering wall torches
    const gateL = new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.0, 2.3), stoneMat);
    gateL.position.set(-2.2, 2.4, -7.6);
    const gateR = gateL.clone();
    gateR.position.x = 2.2;
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.35, 2.4), stoneMat);
    gateTop.position.set(0, 5.15, -7.6);
    const gateDoors = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.6, 0.35), darkWoodMat);
    gateDoors.position.set(0, 1.8, -7.95);
    this.scene.add(gateL, gateR, gateTop, gateDoors);

    // Portcullis iron bars
    for (let px = -1.05; px <= 1.06; px += 0.42) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.9, 6), ironMat);
      bar.position.set(px, 2.35, -7.25);
      this.scene.add(bar);
    }
    for (const py of [1.2, 2.0, 2.8, 3.6]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.08), ironMat);
      hBar.position.set(0, py, -7.25);
      this.scene.add(hBar);
    }

    // Twin wall torches flanking the gatehouse arch
    for (const tx of [-1.7, 1.7]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.45), ironMat);
      bracket.position.set(tx, 2.4, -6.35);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.55, 6), darkWoodMat);
      handle.position.set(tx, 2.55, -6.22);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), flameMat);
      flame.position.set(tx, 2.95, -6.22);
      this.torchFlames.push(flame);
      this.scene.add(bracket, handle, flame);
    }

    // Distant pine silhouettes atop north ridges for atmospheric depth
    const ridgePines: [number, number, number][] = [
      [-9.5, -12.6, 1.25],
      [-5.2, -13.4, 1.4],
      [-1.0, -14.0, 1.15],
      [4.2, -13.2, 1.35],
      [9.4, -12.5, 1.2],
      [-15.6, -4.5, 1.3],
      [15.6, -3.2, 1.35]
    ];
    for (const [rx, rz, rs] of ridgePines) {
      const ry = getTerrainHeight(rx, rz);
      const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.95 * rs, 3.0 * rs, 6), yewMat);
      tMesh.position.set(rx, ry + 1.25 * rs, rz);
      this.scene.add(tMesh);
    }

    // 3. Half-Timbered Guildhall (Northwest Courtyard)
    const ghX = -8.4;
    const ghZ = -5.4;
    const ghBaseY = getTerrainHeight(ghX, ghZ);
    const guildGroup = new THREE.Group();
    guildGroup.position.set(ghX, ghBaseY, ghZ);

    const ghPlinth = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.0, 3.1), stoneMat);
    ghPlinth.position.y = 0.05; // extends underground so corners never float
    const ghBody = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.25, 2.8), plasterMat);
    ghBody.position.y = 1.65;

    // Dark oak vertical/horizontal/diagonal half-timber framing
    for (const bx of [-1.98, -0.65, 0.65, 1.98]) {
      const postF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.32, 0.12), darkWoodMat);
      postF.position.set(bx, 1.65, 1.42);
      const postB = postF.clone();
      postB.position.z = -1.42;
      guildGroup.add(postF, postB);
    }
    for (const by of [0.62, 1.72, 2.75]) {
      const beamF = new THREE.Mesh(new THREE.BoxGeometry(4.12, 0.14, 0.12), darkWoodMat);
      beamF.position.set(0, by, 1.42);
      guildGroup.add(beamF);
    }
    for (const side of [-1.32, 1.32]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), darkWoodMat);
      brace.position.set(side, 2.22, 1.42);
      brace.rotation.z = side > 0 ? 0.55 : -0.55;
      guildGroup.add(brace);
    }
    // East gable timbers facing plaza
    for (const bz of [-1.36, 0, 1.36]) {
      const sidePost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.32, 0.14), darkWoodMat);
      sidePost.position.set(2.02, 1.65, bz);
      guildGroup.add(sidePost);
    }

    // Steep pitched roof with ridge beam & chimney
    const roofGeo = new THREE.ConeGeometry(3.25, 2.2, 4);
    roofGeo.rotateY(Math.PI / 4);
    const ghRoof = new THREE.Mesh(roofGeo, roofSlateMat);
    ghRoof.scale.set(1.06, 1.0, 0.78);
    ghRoof.position.y = 3.8;
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.16, 0.16), darkWoodMat);
    ridgeBeam.position.y = 4.82;
    const ghChimney = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.7, 0.58), darkStoneMat);
    ghChimney.position.set(-1.35, 4.3, -0.55);

    // Warm glowing leaded-glass windows & arched door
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
    const ghDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.4, 0.12), darkWoodMat);
    ghDoor.position.set(0, 1.25, 1.44);
    guildGroup.add(ghPlinth, ghBody, ghRoof, ridgeBeam, ghChimney, ghDoor);

    // Timber lean-to awning sheltering the Artisan Crafting Workbench on the east side
    const awningRoof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 2.3), roofSlateMat);
    awningRoof.position.set(2.95, 2.35, 1.05);
    awningRoof.rotation.z = -0.22;
    const awnPost1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), darkWoodMat);
    awnPost1.position.set(3.82, 1.05, 0.15);
    const awnPost2 = awnPost1.clone();
    awnPost2.position.set(3.82, 1.05, 1.95);
    guildGroup.add(awningRoof, awnPost1, awnPost2);
    this.scene.add(guildGroup);

    // Artisan Crafting Workbench (`craft_arrow_shafts`)
    const wbX = -5.6;
    const wbZ = -4.1;
    const wbY = getTerrainHeight(wbX, wbZ);
    const benchGroup = new THREE.Group();
    benchGroup.position.set(wbX, wbY, wbZ);
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 0.85), woodMat);
    benchTop.position.y = 0.78;
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.32, 0.32]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.12), darkWoodMat);
        leg.position.set(lx, 0.36, lz);
        benchGroup.add(leg);
      }
    }
    const benchLogs = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 6), woodMat);
    benchLogs.rotation.z = Math.PI / 2;
    benchLogs.position.set(-0.32, 0.94, 0.05);
    const benchTool = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.1), steelMat);
    benchTool.position.set(0.35, 0.89, -0.05);
    benchTool.rotation.y = 0.4;
    benchGroup.add(benchTop, benchLogs, benchTool);
    this.scene.add(benchGroup);
    this.registerInteractive(benchGroup, {
      type: 'crafting',
      id: 'craft_arrow_shafts',
      name: 'Artisan Workbench'
    });

    // 4. Central Courtyard Hearth & Campfire (`cook_shrimp`)
    const hearthGroup = new THREE.Group();
    const hy = getTerrainHeight(0, 0);
    hearthGroup.position.set(0, hy, 0);
    const hearthRing = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, 0.42, 12), stoneMat);
    hearthRing.position.y = 0.18;
    const ashBed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: '#2b1e19', roughness: 0.95 })
    );
    ashBed.position.y = 0.38;
    const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.15, 7), flameMat);
    flameMesh.position.y = 0.92;
    this.flameMesh = flameMesh;

    const spitL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 6), ironMat);
    spitL.position.set(-0.68, 0.82, 0);
    spitL.rotation.z = -0.14;
    const spitR = spitL.clone();
    spitR.position.x = 0.68;
    spitR.rotation.z = 0.14;
    const spitBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), ironMat);
    spitBar.rotation.z = Math.PI / 2;
    spitBar.position.y = 1.48;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.36, 8), ironMat);
    pot.position.y = 1.18;
    hearthGroup.add(hearthRing, ashBed, flameMesh, spitL, spitR, spitBar, pot);
    this.scene.add(hearthGroup);
    this.registerInteractive(hearthGroup, {
      type: 'cooking',
      id: 'cook_shrimp',
      name: 'Courtyard Hearth'
    });

    // 5. Whisperwood Grove Trees (using 100% valid src/data/skillsData.ts IDs)
    const makePine = (
      x: number,
      z: number,
      scale: number,
      mat: THREE.Material,
      nodeId: string,
      name: string
    ) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23 * scale, 0.34 * scale, 1.85 * scale, 7),
        woodMat
      );
      trunk.position.y = 0.82 * scale;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.32 * scale, 1.55 * scale, 7), mat);
      c1.position.y = 2.05 * scale;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.0 * scale, 1.38 * scale, 7), mat);
      c2.position.y = 2.95 * scale;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.68 * scale, 1.2 * scale, 7), mat);
      c3.position.y = 3.75 * scale;
      treeGroup.add(trunk, c1, c2, c3);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    const makeOak = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 * scale, 0.42 * scale, 2.0 * scale, 7),
        darkWoodMat
      );
      trunk.position.y = 0.85 * scale;
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15 * scale, 0), oakLeafMat);
      crown1.position.set(0, 2.55 * scale, 0);
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * scale, 0), oakLeafMat);
      crown2.position.set(-0.65 * scale, 2.25 * scale, 0.3 * scale);
      const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78 * scale, 0), oakLeafMat);
      crown3.position.set(0.62 * scale, 2.35 * scale, -0.25 * scale);
      treeGroup.add(trunk, crown1, crown2, crown3);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    const makeWillow = (x: number, z: number, scale: number, nodeId: string, name: string) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, getTerrainHeight(x, z), z);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22 * scale, 0.38 * scale, 2.2 * scale, 7),
        woodMat
      );
      trunk.position.y = 0.95 * scale;
      trunk.rotation.z = -0.14;
      const canopyTop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * scale, 0), willowMat);
      canopyTop.position.set(0.2 * scale, 2.55 * scale, 0);
      canopyTop.scale.set(1.2, 0.72, 1.15);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32 * scale, 1.75 * scale, 5), willowMat);
        frond.position.set(
          0.2 * scale + Math.cos(ang) * 0.85 * scale,
          1.62 * scale,
          Math.sin(ang) * 0.85 * scale
        );
        frond.rotation.x = Math.PI;
        treeGroup.add(frond);
      }
      treeGroup.add(trunk, canopyTop);
      this.scene.add(treeGroup);
      this.registerInteractive(treeGroup, { type: 'gathering', id: nodeId, name });
    };

    // Flanking tree placement leaves Guildhall facade, glowing windows & Workbench unobstructed!
    makePine(-5.6, -0.3, 1.05, pineMat, 'normal_tree', 'Courtyard Pine');
    makeOak(-9.5, -1.2, 1.0, 'oak_tree', 'Oak Tree');
    makeWillow(-9.7, 2.5, 1.0, 'willow_tree', 'Willow Tree');
    makePine(-3.2, -6.4, 1.22, yewMat, 'yew_tree', 'Ancient Yew');

    // 6. Quarry Mining Outcrop (using 100% valid src/data/skillsData.ts IDs)
    const makeOreRock = (x: number, z: number, color: string, nodeId: string, name: string) => {
      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, getTerrainHeight(x, z), z);
      const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), stoneMat);
      baseRock.position.y = 0.56;
      baseRock.scale.set(1.22, 0.85, 1.08);
      const oreMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.32,
        metalness: 0.68,
        flatShading: true
      });
      const vein1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), oreMat);
      vein1.position.set(0.26, 0.86, 0.24);
      const vein2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), oreMat);
      vein2.position.set(-0.28, 0.72, -0.22);
      const vein3 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), oreMat);
      vein3.position.set(0.05, 1.02, -0.18);
      rockGroup.add(baseRock, vein1, vein2, vein3);
      rockGroup.scale.setScalar(1.1);
      this.scene.add(rockGroup);
      this.registerInteractive(rockGroup, { type: 'gathering', id: nodeId, name });
    };
    makeOreRock(5.5, -2.1, '#f59e0b', 'copper_rock', 'Copper Vein');
    makeOreRock(7.6, -1.1, '#e2e8f0', 'tin_rock', 'Tin Vein');
    makeOreRock(6.2, -4.4, '#38bdf8', 'iron_rock', 'Iron Vein');

    // 7. Blacksmith Pavilion, Forge & Anvil (`smelt_bronze_bar`) — open pitch facing courtyard camera!
    const smithX = 5.9;
    const smithZ = 1.45;
    const smithGroup = new THREE.Group();
    smithGroup.position.set(smithX, getTerrainHeight(smithX, smithZ), smithZ);

    const furnace = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.05, 1.5), darkStoneMat);
    furnace.position.set(0.35, 0.92, -0.05);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.15, 0.88), stoneMat);
    chimney.position.set(0.35, 2.95, -0.05);
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 1.12), darkStoneMat);
    chimneyCap.position.set(0.35, 4.08, -0.05);
    const emberSlot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.88), flameMat);
    emberSlot.position.set(-0.5, 0.76, -0.05);

    // Tall rear-pitched timber canopy opened toward courtyard so glowing embers & anvil shine clearly
    for (const [px, pz, ph] of [
      [-1.7, -1.0, 2.95],
      [-1.7, 1.05, 3.05],
      [0.98, -1.0, 2.45],
      [0.98, 1.05, 2.55]
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, ph, 0.14), darkWoodMat);
      post.position.set(px, ph / 2 - 0.1, pz);
      smithGroup.add(post);
    }
    const smithRoof = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.15, 2.45), roofSlateMat);
    smithRoof.position.set(-0.36, 2.75, 0.02);
    smithRoof.rotation.z = -0.22; // tilts open toward the courtyard camera!

    // Anvil & quench trough
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.54, 8), woodMat);
    stump.position.set(-1.32, 0.24, 0.58);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.4, 0.38), ironMat);
    anvil.position.set(-1.32, 0.64, 0.58);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.46, 1.08), woodMat);
    trough.position.set(-0.08, 0.2, 1.32);

    smithGroup.add(furnace, chimney, chimneyCap, emberSlot, smithRoof, stump, anvil, trough);
    this.scene.add(smithGroup);
    this.registerInteractive(smithGroup, {
      type: 'smithing',
      id: 'smelt_bronze_bar',
      name: 'Oakhaven Forge'
    });

    // Granary Crates near Field Rat patrol for storytelling
    const addCrate = (x: number, z: number, s = 1, rot = 0.2) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68 * s, 0.68 * s, 0.68 * s), woodMat);
      crate.position.set(x, getTerrainHeight(x, z) + 0.31 * s, z);
      crate.rotation.y = rot;
      this.scene.add(crate);
    };
    const addBarrel = (x: number, z: number) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8), woodMat);
      barrel.position.set(x, getTerrainHeight(x, z) + 0.34, z);
      this.scene.add(barrel);
    };
    addCrate(3.65, -1.65, 1.0, 0.25);
    addCrate(4.25, -1.25, 0.78, -0.35);
    addBarrel(3.45, -1.0);

    // 8. Fishing Pond, Fog-Integrated Elliptical Water Shader, Shoreline Boulders/Reeds & Dock Pier
    this.waterMesh = createWaterMesh({
      width: 8.4,
      depth: 6.4,
      segments: 34,
      deepColor: '#0e4163',
      shallowColor: '#22d3ee',
      foamColor: '#dff8fa',
      sunColor: '#ffd79c',
      twilightColor: '#4c3b78',
      fogColor: FOG_COLOR_HEX,
      fogDensity: FOG_DENSITY,
      sunDirection: SUN_DIR
    });
    this.waterMesh.position.set(POND_CENTER_X, 0.02, POND_CENTER_Z);
    this.scene.add(this.waterMesh);

    // Mossy low-poly shoreline boulders & reed tufts blending pond bank organically
    const reedMat = new THREE.MeshStandardMaterial({ color: '#4d6f3b', roughness: 0.9, flatShading: true });
    const cattailMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.85 });
    const pondBoulders: [number, number, number][] = [
      [-9.5, 4.9, 0.42],
      [-8.6, 6.7, 0.38],
      [-3.4, 6.4, 0.35],
      [-3.2, 2.0, 0.34],
      [-7.6, 1.9, 0.4],
      [-9.8, 3.2, 0.32]
    ];
    for (const [bx, bz, bs] of pondBoulders) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(bs, 0), stoneMat);
      boulder.scale.set(1.25, 0.72, 1.0);
      boulder.position.set(bx, getTerrainHeight(bx, bz) + bs * 0.25, bz);
      this.scene.add(boulder);
    }
    const reedClusters: [number, number][] = [
      [-8.9, 2.5],
      [-9.2, 5.7],
      [-4.2, 6.9],
      [-3.6, 2.0]
    ];
    for (const [rx, rz] of reedClusters) {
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
    // Individual wooden planks & crossbeams
    for (let i = 0; i < 8; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 1.48), woodMat);
      plank.position.set(-1.95 - i * 0.4, deckBaseY, 3.2);
      dockGroup.add(plank);
    }
    for (const bz of [2.66, 3.74]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.14), darkWoodMat);
      beam.position.set(-3.35, deckBaseY - 0.1, bz);
      dockGroup.add(beam);
    }
    // Mooring posts
    for (const [px, pz] of [
      [-4.65, 2.52],
      [-4.65, 3.88],
      [-2.85, 2.52],
      [-2.85, 3.88]
    ]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 7), darkWoodMat);
      piling.position.set(px, 0.25, pz);
      dockGroup.add(piling);
    }
    // Lantern post at landward end of pier
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 6), darkWoodMat);
    lanternPost.position.set(-1.7, 0.9, 3.0);
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.34, 6),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.25 })
    );
    lanternGlass.position.set(-1.7, 1.65, 3.0);
    dockGroup.add(lanternPost, lanternGlass);
    this.scene.add(dockGroup);

    const makeFishingSpot = (x: number, z: number, nodeId: string, name: string) => {
      const spotGroup = new THREE.Group();
      spotGroup.position.set(x, 0.07, z);
      const hitDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.85, 0.28, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      const ringGeo = new THREE.RingGeometry(0.32, 0.44, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#a5f3fc',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      this.rippleRings.push(ring);
      const bobber = new THREE.Group();
      const floatBot = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 7, 7),
        new THREE.MeshStandardMaterial({ color: '#e5d8bd', roughness: 0.6 })
      );
      const floatTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 7, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#b94444', roughness: 0.55 })
      );
      floatTop.position.y = 0.015;
      bobber.add(floatBot, floatTop);
      bobber.position.y = 0.08;
      spotGroup.add(hitDisc, ring, bobber);
      this.scene.add(spotGroup);
      this.registerInteractive(spotGroup, { type: 'gathering', id: nodeId, name });
    };
    makeFishingSpot(-4.9, 3.4, 'shrimp_spot', 'Shrimp Shallows');
    makeFishingSpot(-7.3, 5.2, 'trout_spot', 'Trout Rapids');
    // Allow tapping the wooden dock planks to fish shrimp too
    this.registerInteractive(dockGroup, { type: 'gathering', id: 'shrimp_spot', name: 'Shrimp Shallows' });

    // 9. Ancient Magic Shrine (South) with Glowing Rune Obelisks & Pulsing Aura Ring
    const shrineGroup = new THREE.Group();
    const shrineY = getTerrainHeight(0, 6.4);
    shrineGroup.position.set(0, shrineY, 6.4);
    const shrineBase = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.45, 0.36, 8), stoneMat);
    shrineBase.position.y = 0.16;

    const auraGeo = new THREE.RingGeometry(0.85, 1.15, 28);
    auraGeo.rotateX(-Math.PI / 2);
    this.shrineAuraRing = new THREE.Mesh(
      auraGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.6,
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
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.48, 0.32), darkStoneMat);
      pillar.position.set(ox, 0.9, oz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 4), darkStoneMat);
      cap.position.set(ox, 1.78, oz);
      cap.rotation.y = Math.PI / 4;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.35), runeMat);
      band.position.set(ox, 1.12, oz);
      shrineGroup.add(pillar, cap, band);
    }

    this.crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
    this.crystalMesh.position.y = 1.75;
    shrineGroup.add(this.crystalMesh);
    this.scene.add(shrineGroup);

    // 10. Market Stall with Red-and-Cream Striped Canopy (`oakhaven_general`)
    const stallX = 4.6;
    const stallZ = 4.9;
    const stallGroup = new THREE.Group();
    stallGroup.position.set(stallX, getTerrainHeight(stallX, stallZ), stallZ);
    stallGroup.rotation.y = -0.35;

    const stallCounter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.92, 0.95), woodMat);
    stallCounter.position.y = 0.44;
    // Weathered muted burgundy & aged linen awning matching twilight palette
    const clothRed = new THREE.MeshStandardMaterial({ color: '#7f2f2f', roughness: 0.88, flatShading: true });
    const clothCream = new THREE.MeshStandardMaterial({ color: '#cfc0a4', roughness: 0.9, flatShading: true });
    const stripeCount = 5;
    for (let i = 0; i < stripeCount; i++) {
      const sw = 2.6 / stripeCount;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(sw, 0.14, 1.48),
        i % 2 === 0 ? clothRed : clothCream
      );
      stripe.position.set(-1.3 + sw * (i + 0.5), 2.12, 0);
      stripe.rotation.x = 0.18;
      stallGroup.add(stripe);
    }
    for (const px of [-1.16, 1.16]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.15, 6), darkWoodMat);
      post.position.set(px, 1.05, -0.45);
      stallGroup.add(post);
    }
    stallGroup.add(stallCounter);
    this.scene.add(stallGroup);
    addCrate(6.05, 4.75, 0.85, 0.4);
    addBarrel(6.05, 5.45);

    this.registerInteractive(stallGroup, {
      type: 'shop',
      id: 'oakhaven_general',
      name: 'Oakhaven General Supply'
    });

    // 11. All 6 Interactive NPCs with Quest Markers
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
      const npc = this.createNpcProxy(spec.id, spec.robe, spec.trim, darkWoodMat, steelMat, goldMat);
      const ny = getTerrainHeight(spec.x, spec.z);
      npc.position.set(spec.x, ny, spec.z);
      this.scene.add(npc);
      this.registerInteractive(npc, { type: 'npc', id: spec.id, name: spec.name });

      if (spec.questId) {
        const markerMat = new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 0.95,
          roughness: 0.25,
          metalness: 0.3
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), markerMat);
        marker.position.set(0, 2.02, 0);
        npc.add(marker);
        this.questMarkers.push({
          questId: spec.questId,
          marker,
          mat: markerMat,
          baseY: 2.02
        });
      } else if (spec.id === 'veylan') {
        const markerMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.95,
          roughness: 0.25
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), markerMat);
        marker.position.set(0, 2.02, 0);
        marker.visible = false;
        npc.add(marker);
        this.questMarkers.push({
          questId: 'shadows_whisperwood',
          marker,
          mat: markerMat,
          baseY: 2.02,
          secondaryForVeylan: true
        });
      }
    }

    // 12. Tap-to-Move Animated Destination Ring
    const ringGeo = new THREE.RingGeometry(0.26, 0.5, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.destRing = new THREE.Mesh(ringGeo, ringMat);
    this.destRing.visible = false;
    this.scene.add(this.destRing);

    // 13. Player Knight Proxy
    this.buildPlayerKnight(woodMat, goldMat, steelMat);

    // 14. Visible Idle Patrol Enemies + Active Combat Enemy Proxy
    this.buildPatrolEnemies(ironMat);
    this.buildActiveEnemy(ironMat);
  }

  private buildParticles(): void {
    this.particleTexture = createSoftParticleTexture();

    // FFX Pyreflies / Twilight Spirit Motes around Shrine, Pond, and Grove
    const pyreflyCount = 56;
    const pPositions = new Float32Array(pyreflyCount * 3);
    const pColors = new Float32Array(pyreflyCount * 3);
    this.pyreflyBasePos = new Float32Array(pyreflyCount * 3);
    this.pyreflyPhases = new Float32Array(pyreflyCount);

    const palette = [
      new THREE.Color('#67e8f9'),
      new THREE.Color('#fef08a'),
      new THREE.Color('#c4b5fd')
    ];

    for (let i = 0; i < pyreflyCount; i++) {
      let bx = 0;
      let bz = 0;
      if (i < 20) {
        // Around Ancient Shrine
        const a = Math.random() * Math.PI * 2;
        const r = 0.8 + Math.random() * 2.4;
        bx = Math.cos(a) * r;
        bz = 6.4 + Math.sin(a) * r;
      } else if (i < 40) {
        // Floating over Pond
        bx = POND_CENTER_X + (Math.random() - 0.5) * 6.8;
        bz = POND_CENTER_Z + (Math.random() - 0.5) * 4.8;
      } else {
        // Whisperwood Grove
        bx = -6.2 + (Math.random() - 0.5) * 5.2;
        bz = -2.2 + (Math.random() - 0.5) * 4.4;
      }
      const by = getTerrainHeight(bx, bz) + 0.45 + Math.random() * 2.4;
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

    const pyreflyGeo = new THREE.BufferGeometry();
    pyreflyGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pyreflyGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const pyreflyMat = new THREE.PointsMaterial({
      size: 0.34,
      ...(this.particleTexture ? { map: this.particleTexture } : {}),
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.pyrefliesPoints = new THREE.Points(pyreflyGeo, pyreflyMat);
    this.scene.add(this.pyrefliesPoints);

    // Rising Hearth & Forge Ember Sparks
    const emberCount = 38;
    const ePositions = new Float32Array(emberCount * 3);
    this.emberOrigins = new Float32Array(emberCount * 3);
    this.emberAges = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      const fromHearth = i < 20;
      const ox = fromHearth ? (Math.random() - 0.5) * 0.5 : 5.1 + (Math.random() - 0.5) * 0.45;
      const oy = fromHearth ? getTerrainHeight(0, 0) + 0.85 : getTerrainHeight(5.8, 1.45) + 0.9;
      const oz = fromHearth ? (Math.random() - 0.5) * 0.5 : 1.45 + (Math.random() - 0.5) * 0.45;
      this.emberOrigins[i * 3] = ox;
      this.emberOrigins[i * 3 + 1] = oy;
      this.emberOrigins[i * 3 + 2] = oz;
      const age = Math.random();
      this.emberAges[i] = age;
      ePositions[i * 3] = ox;
      ePositions[i * 3 + 1] = oy + age * 2.8;
      ePositions[i * 3 + 2] = oz;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(ePositions, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.16,
      color: '#ffae42',
      ...(this.particleTexture ? { map: this.particleTexture } : {}),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.scene.add(this.emberPoints);
  }

  private registerInteractive(object: THREE.Object3D, interaction: SceneInteraction): void {
    this.interactiveObjects.push({ object, interaction });
  }

  private createNpcProxy(
    id: string,
    robeColor: string,
    trimColor: string,
    woodMat: THREE.Material,
    steelMat: THREE.Material,
    goldMat: THREE.Material
  ): THREE.Group {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.82, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.62 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#dfbe9f', roughness: 0.72 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.9 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.12, 8), robeMat);
    body.position.y = 0.56;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.16, 8), trimMat);
    collar.position.y = 1.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), skinMat);
    head.position.y = 1.38;
    group.add(body, collar, head);

    // Distinct character silhouette props & headwear per NPC
    if (id === 'veylan') {
      // Pointed twilight wizard/scout hat + glowing cyan staff
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 8), robeMat);
      brim.position.y = 1.54;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 7), robeMat);
      cone.position.y = 1.84;
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.85, 6), woodMat);
      staff.position.set(0.38, 0.92, 0.14);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: '#67e8f9' })
      );
      orb.position.set(0.38, 1.9, 0.14);
      group.add(brim, cone, staff, orb);
    } else if (id === 'torin') {
      // Leather smith apron + forging hammer
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.1), darkMat);
      apron.position.set(0, 0.54, 0.26);
      const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 5), woodMat);
      hHandle.position.set(0.38, 0.78, 0.15);
      hHandle.rotation.z = -0.25;
      const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), steelMat);
      hHead.position.set(0.48, 1.12, 0.15);
      group.add(apron, hHandle, hHead);
    } else if (id === 'mirabel') {
      // Arcane hood + open tome
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 7), robeMat);
      hood.position.set(0, 1.54, -0.05);
      hood.rotation.x = -0.18;
      const tome = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.34), trimMat);
      tome.position.set(0.32, 0.92, 0.24);
      tome.rotation.x = 0.45;
      group.add(hood, tome);
    } else if (id === 'aldric') {
      // Captain steel helm, red plume, cape & shoulder pauldrons
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 8), steelMat);
      helm.position.y = 1.41;
      const plume = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.24, 0.38),
        new THREE.MeshStandardMaterial({ color: '#9f2a2a', roughness: 0.7 })
      );
      plume.position.set(0, 1.66, -0.02);
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.88, 0.07),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.85 })
      );
      cape.position.set(0, 0.68, -0.28);
      const pL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), goldMat);
      pL.position.set(-0.34, 1.06, 0);
      const pR = pL.clone();
      pR.position.x = 0.34;
      group.add(helm, plume, cape, pL, pR);
    } else if (id === 'elara') {
      // Cream hearthkeeper apron, shawl & hair bun
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.68, 0.1), trimMat);
      apron.position.set(0, 0.48, 0.25);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), woodMat);
      bun.position.set(0, 1.49, -0.18);
      group.add(apron, bun);
    } else if (id === 'garrick') {
      // Merchant satchel/pack & feathered cap
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 8), darkMat);
      cap.position.y = 1.56;
      const feather = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.1), goldMat);
      feather.position.set(0.18, 1.72, -0.04);
      feather.rotation.z = -0.35;
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.26), woodMat);
      pack.position.set(0, 0.72, -0.32);
      group.add(cap, feather, pack);
    }

    return group;
  }

  private buildPlayerKnight(
    woodMat: THREE.Material,
    goldMat: THREE.Material,
    steelMat: THREE.Material
  ): void {
    const playerGroup = new THREE.Group();
    const tunicMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.72, flatShading: true });
    const capeMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.88, flatShading: true });

    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.39, 1.06, 8), tunicMat);
    tunic.position.y = 0.62;
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.08), capeMat);
    cape.position.set(0, 0.68, -0.3);
    cape.rotation.x = 0.14;

    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), steelMat);
    helm.position.y = 1.42;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.38), goldMat);
    crest.position.set(0, 1.62, 0);

    const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 6), steelMat);
    pauldronL.position.set(-0.38, 1.1, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.38;

    const swordGroup = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.96, 0.12), steelMat);
    blade.position.y = 0.55;
    const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.1), goldMat);
    crossguard.position.y = 0.1;
    swordGroup.add(blade, crossguard);
    swordGroup.position.set(0.43, 0.84, 0.2);
    swordGroup.rotation.z = -0.28;
    this.swordGroup = swordGroup;
    this.swordMesh = blade;

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.09), woodMat);
    shield.position.set(-0.38, 0.88, 0.24);
    const shieldBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), goldMat);
    shieldBoss.rotation.x = Math.PI / 2;
    shieldBoss.position.set(0, 0, 0.05);
    shield.add(shieldBoss);
    this.shieldMesh = shield;

    playerGroup.add(tunic, cape, helm, crest, pauldronL, pauldronR, swordGroup, shield);
    const px = STATIONS.idle.playerPos.x;
    const pz = STATIONS.idle.playerPos.z;
    playerGroup.position.set(px, getTerrainHeight(px, pz), pz);
    playerGroup.rotation.y = Math.PI; // face Hearth & Courtyard initially
    this.scene.add(playerGroup);
    this.playerGroup = playerGroup;
  }

  private buildPatrolEnemies(ironMat: THREE.Material): void {
    // 1. Field Rat (Lv 3) — clearly visible near eastern granary crates on initial camera shot
    const ratGroup = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#7a6855', roughness: 0.92, flatShading: true });
    const earMat = new THREE.MeshStandardMaterial({ color: '#c49691', roughness: 0.8 });
    const ratBody = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), furMat);
    ratBody.scale.set(0.88, 0.72, 1.38);
    ratBody.position.set(0, 0.24, 0);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 6), furMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.22, 0.52);
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), earMat);
    earL.position.set(-0.14, 0.42, 0.26);
    const earR = earL.clone();
    earR.position.x = 0.14;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 0.62, 5), earMat);
    tail.rotation.x = -Math.PI / 2.2;
    tail.position.set(0, 0.18, -0.58);
    // Invisible larger tap target for mobile ergonomics
    const ratHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 0.95, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    ratHit.position.y = 0.45;
    ratGroup.add(ratBody, snout, earL, earR, tail, ratHit);
    const rx = 2.55;
    const rz = -1.05;
    ratGroup.position.set(rx, getTerrainHeight(rx, rz), rz);
    this.scene.add(ratGroup);
    this.registerInteractive(ratGroup, { type: 'combat', id: 'field_rat', name: 'Field Rat (Lv 3)' });
    this.patrolProxies.push({
      enemyId: 'field_rat',
      group: ratGroup,
      homeX: rx,
      homeZ: rz,
      radius: 0.42,
      speed: 0.95,
      phase: 0.4,
      tailOrClub: tail
    });

    // 2. Goblin Raider (Lv 11) — northeast combat ring
    const gobGroup = new THREE.Group();
    const gobMat = new THREE.MeshStandardMaterial({ color: '#5a7338', roughness: 0.85, flatShading: true });
    const loinMat = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.9 });
    const gobTorso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.42), gobMat);
    gobTorso.position.y = 0.58;
    const loin = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.25, 0.44), loinMat);
    loin.position.y = 0.32;
    const gobHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), gobMat);
    gobHead.position.y = 1.18;
    const gEarL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), gobMat);
    gEarL.rotation.z = Math.PI / 2.2;
    gEarL.position.set(-0.32, 1.22, 0);
    const gEarR = gEarL.clone();
    gEarR.rotation.z = -Math.PI / 2.2;
    gEarR.position.x = 0.32;
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 0.78, 6), ironMat);
    club.position.set(0.42, 0.72, 0.18);
    club.rotation.z = -0.35;
    gobGroup.add(gobTorso, loin, gobHead, gEarL, gEarR, club);
    const gx = 2.2;
    const gz = -3.9;
    gobGroup.position.set(gx, getTerrainHeight(gx, gz), gz);
    this.scene.add(gobGroup);
    this.registerInteractive(gobGroup, { type: 'combat', id: 'goblin_raider', name: 'Goblin Raider (Lv 11)' });
    this.patrolProxies.push({
      enemyId: 'goblin_raider',
      group: gobGroup,
      homeX: gx,
      homeZ: gz,
      radius: 0.72,
      speed: 0.75,
      phase: 2.1,
      tailOrClub: club
    });
  }

  private buildActiveEnemy(ironMat: THREE.Material): void {
    const enemyGroup = new THREE.Group();

    // 1. Dedicated quadruped Field Rat rig
    const ratRig = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#87725e', roughness: 0.9, flatShading: true });
    const earMat = new THREE.MeshStandardMaterial({ color: '#cc9d97', roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1a1210' });
    const rBody = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), furMat);
    rBody.scale.set(0.88, 0.72, 1.42);
    rBody.position.set(0, 0.28, 0);
    const rSnout = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 6), furMat);
    rSnout.rotation.x = Math.PI / 2;
    rSnout.position.set(0, 0.25, 0.56);
    const rNose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), earMat);
    rNose.position.set(0, 0.25, 0.75);
    const rEarL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), earMat);
    rEarL.position.set(-0.16, 0.48, 0.28);
    const rEarR = rEarL.clone();
    rEarR.position.x = 0.16;
    const rEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 5, 5), eyeMat);
    rEyeL.position.set(-0.1, 0.32, 0.45);
    const rEyeR = rEyeL.clone();
    rEyeR.position.x = 0.1;
    const rTail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.7, 5), earMat);
    rTail.rotation.x = -Math.PI / 2.2;
    rTail.position.set(0, 0.2, -0.66);
    for (const [px, pz] of [
      [-0.18, 0.24],
      [0.18, 0.24],
      [-0.18, -0.22],
      [0.18, -0.22]
    ]) {
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.16), furMat);
      paw.position.set(px, 0.07, pz);
      ratRig.add(paw);
    }
    ratRig.add(rBody, rSnout, rNose, rEarL, rEarR, rEyeL, rEyeR, rTail);
    this.activeRatRig = ratRig;
    this.activeRatTail = rTail;

    // 2. Dedicated Goblin Raider rig
    const gobRig = new THREE.Group();
    const gobMat = new THREE.MeshStandardMaterial({ color: '#5a7338', roughness: 0.85, flatShading: true });
    const loinMat = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.9 });
    const gTorso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.86, 0.44), gobMat);
    gTorso.position.y = 0.6;
    const gLoin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.26, 0.46), loinMat);
    gLoin.position.y = 0.32;
    const gHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), gobMat);
    gHead.position.y = 1.2;
    const gEarL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 4), gobMat);
    gEarL.rotation.z = Math.PI / 2.2;
    gEarL.position.set(-0.35, 1.24, 0);
    const gEarR = gEarL.clone();
    gEarR.rotation.z = -Math.PI / 2.2;
    gEarR.position.x = 0.35;
    const gClub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.84, 6), ironMat);
    gClub.position.set(0.45, 0.78, 0.22);
    gClub.rotation.z = -0.35;
    gobRig.add(gTorso, gLoin, gHead, gEarL, gEarR, gClub);
    gobRig.visible = false;
    this.activeGoblinRig = gobRig;
    this.activeGoblinClub = gClub;

    // 3. Generic creature/humanoid rig tinted per EnemyDef for higher-tier foes
    const humRig = new THREE.Group();
    this.enemyBodyMat = new THREE.MeshStandardMaterial({
      color: '#5a7338',
      roughness: 0.85,
      flatShading: true
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.05, 0.52), this.enemyBodyMat);
    torso.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), this.enemyBodyMat);
    head.position.y = 1.42;
    const weapon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 6), ironMat);
    weapon.position.set(0.48, 0.88, 0.22);
    weapon.rotation.z = -0.38;
    this.enemyWeaponMesh = weapon;
    humRig.add(torso, head, weapon);
    humRig.visible = false;
    this.activeHumanoidRig = humRig;

    // Generous invisible tap target
    const hitCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 1.5, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    hitCyl.position.y = 0.75;

    enemyGroup.add(ratRig, gobRig, humRig, hitCyl);
    const ex = 2.0;
    const ez = -0.8;
    enemyGroup.position.set(ex, getTerrainHeight(ex, ez), ez);
    enemyGroup.visible = false;
    this.scene.add(enemyGroup);
    this.enemyGroup = enemyGroup;

    this.registerInteractive(enemyGroup, {
      type: 'combat',
      id: 'field_rat',
      name: 'Active Enemy'
    });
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

  private emitHoverLabel(label: string | null): void {
    if (label === this.lastHoveredLabel) return;
    this.lastHoveredLabel = label;
    this.onHoverChange?.(label);
  }

  private bindPointerEvents(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      this.isPointerDown = true;
      this.isDragging = false;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Safe no-op
      }
    });

    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      if (this.isPointerDown) {
        const dx = e.clientX - this.pointerStartX;
        const dy = e.clientY - this.pointerStartY;
        if (Math.hypot(dx, dy) > 7) {
          this.isDragging = true;
          canvas.style.cursor = 'grabbing';
          this.lastUserOrbitTime = performance.now();
          const deltaX = e.clientX - this.lastPointerX;
          const deltaY = e.clientY - this.lastPointerY;
          this.orbitYaw -= deltaX * 0.007;
          this.orbitPitch = Math.max(0.22, Math.min(1.25, this.orbitPitch + deltaY * 0.006));
        }
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        return;
      }

      const rect = this.container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = this.findInteractiveAtNdc(ndcX, ndcY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      this.emitHoverLabel(hit?.interaction.name ?? null);
    });

    const finishPointer = (e: PointerEvent) => {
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
      if (!this.isPointerDown) {
        this.emitHoverLabel(null);
      }
    });

    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        this.lastUserOrbitTime = performance.now();
        this.orbitDistance = Math.max(5.0, Math.min(18.0, this.orbitDistance + e.deltaY * 0.012));
      },
      { passive: false }
    );
  }

  private handleTap(clientX: number, clientY: number): void {
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    // 1. Check Interactive 3D Objects
    const hit = this.findInteractiveAtNdc(ndcX, ndcY);
    if (hit) {
      soundEffects.playUiClick();
      this.triggerInteraction(hit.interaction, hit.point);
      return;
    }

    // 2. Check Ground Mesh for Tap-to-Move
    this.pointerNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      soundEffects.playUiClick();
      this.moveToPosition(pt.x, pt.z);
    }
  }

  public moveToPosition(x: number, z: number): void {
    let clampedX = Math.max(-10.5, Math.min(10.5, x));
    let clampedZ = Math.max(-7.2, Math.min(7.5, z));

    // Gently keep player out of the deep center of the fishing pond
    if (getTerrainHeight(clampedX, clampedZ) < -0.18) {
      const dx = clampedX - POND_CENTER_X;
      const dz = clampedZ - POND_CENTER_Z;
      const len = Math.hypot(dx, dz) || 1;
      clampedX = Math.max(-10.5, Math.min(10.5, POND_CENTER_X + (dx / len) * 4.0));
      clampedZ = Math.max(-7.2, Math.min(7.5, POND_CENTER_Z + (dz / len) * 2.9));
    }

    const ty = getTerrainHeight(clampedX, clampedZ);
    this.playerTargetPos.set(clampedX, ty, clampedZ);
    this.isPlayerWalking = true;
    this.pendingInteraction = null;

    this.destRing.position.set(clampedX, ty + 0.05, clampedZ);
    this.destRing.scale.set(0.18, 0.18, 0.18);
    this.destRing.visible = true;
    this.destRingTimer = 0;

    this.onInteract?.({
      type: 'move',
      targetPos: this.playerTargetPos.clone()
    });
  }

  private triggerInteraction(interaction: SceneInteraction, hitPoint: THREE.Vector3): void {
    const gy = getTerrainHeight(hitPoint.x, hitPoint.z);
    this.destRing.position.set(hitPoint.x, Math.max(0.06, gy + 0.05), hitPoint.z);
    this.destRing.scale.set(0.2, 0.2, 0.2);
    this.destRing.visible = true;
    this.destRingTimer = 0;

    const dist = Math.hypot(
      this.playerGroup.position.x - hitPoint.x,
      this.playerGroup.position.z - hitPoint.z
    );
    if (dist > 2.2) {
      const dir = new THREE.Vector3(
        hitPoint.x - this.playerGroup.position.x,
        0,
        hitPoint.z - this.playerGroup.position.z
      ).normalize();
      const wx = Math.max(-10.5, Math.min(10.5, hitPoint.x - dir.x * 1.4));
      const wz = Math.max(-7.2, Math.min(7.5, hitPoint.z - dir.z * 1.4));
      this.playerTargetPos.set(wx, getTerrainHeight(wx, wz), wz);
      this.isPlayerWalking = true;
      this.pendingInteraction = interaction;
    } else {
      this.executeInteraction(interaction);
    }
  }

  private executeInteraction(interaction: SceneInteraction): void {
    this.onInteract?.(interaction);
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
        new THREE.RingGeometry(0.2, 0.3, 12),
        new THREE.MeshBasicMaterial({ color: '#c4b5fd', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      group.add(orb, halo);
    }

    const from = start.clone().add(new THREE.Vector3(0, 1.1, 0));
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

  public syncState(state: GameState): void {
    const task = state.activeTask;
    let stationKey = 'idle';
    let label = 'Oakhaven Courtyard';

    let isGatherOrArtisan = false;
    let ticksElapsed = 0;
    let ticksRequired = 0;

    if (task.kind === 'combat') {
      stationKey = 'combat';
      const enemy = getEnemyDef(task.enemyId);
      label = enemy ? `Combat: ${enemy.name}` : 'Combat';
      const isAlive = !!state.combat && state.combat.enemyHp > 0;
      this.enemyGroup.visible = isAlive;
      if (enemy) {
        this.activeEnemyId = enemy.id;
        this.activeRatRig.visible = enemy.id === 'field_rat';
        this.activeGoblinRig.visible = enemy.id === 'goblin_raider';
        this.activeHumanoidRig.visible = enemy.id !== 'field_rat' && enemy.id !== 'goblin_raider';
        this.enemyBodyMat.color.set(enemy.color);
        const s =
          enemy.id === 'field_rat'
            ? 1.08
            : enemy.id === 'adamant_golem' || enemy.id === 'cinder_wyrm' || enemy.id === 'elder_runelord'
              ? 1.24
              : 1.0;
        this.enemyGroup.scale.setScalar(s);
        const ex = 1.85;
        const ez = -0.55;
        this.enemyGroup.position.set(ex, getTerrainHeight(ex, ez), ez);
        this.enemyGroup.lookAt(this.playerGroup.position.x, getTerrainHeight(ex, ez), this.playerGroup.position.z);
        const entry = this.interactiveObjects.find((o) => o.object === this.enemyGroup);
        if (entry) {
          entry.interaction.id = enemy.id;
          entry.interaction.name = `${enemy.name} (Lv ${enemy.combatLevel})`;
        }
      }
      for (const p of this.patrolProxies) {
        p.group.visible = !(isAlive && p.enemyId === task.enemyId);
      }
    } else {
      this.enemyGroup.visible = false;
      for (const p of this.patrolProxies) {
        p.group.visible = true;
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

    // Update floating quest status markers above NPCs
    for (const qm of this.questMarkers) {
      const progress = state.quests[qm.questId];
      if (qm.secondaryForVeylan) {
        const show = !!progress && progress.status === 'in_progress' && progress.stepIndex === 0;
        qm.marker.visible = show;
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

    // Update overhead progress and health bars
    this.hitsplatMgr.updatePlayerProgress(
      this.playerGroup.position,
      isGatherOrArtisan,
      label,
      ticksElapsed,
      ticksRequired
    );

    const inCombat = !!state.combat && state.combat.enemyHp > 0;
    const enemyDef = state.combat ? getEnemyDef(state.combat.enemyId) : undefined;
    const barOffsetY = enemyDef?.id === 'field_rat' ? 1.48 : 2.18;
    this.hitsplatMgr.updateEnemyHealth(
      this.enemyGroup.position,
      inCombat,
      enemyDef?.name ?? 'Enemy',
      state.combat?.enemyHp ?? 0,
      enemyDef?.maxHp ?? 1,
      barOffsetY
    );

    // Station focus mode transitions — physically walk the knight when entering an active station
    if (stationKey !== this.currentStationKey) {
      this.currentStationKey = stationKey;
      const focus = STATIONS[stationKey] ?? STATIONS.idle;
      this.targetLookAt.copy(focus.lookAt);

      const timeSinceOrbit = performance.now() - this.lastUserOrbitTime;
      if (timeSinceOrbit > 6000) {
        this.orbitYaw = focus.yaw;
        this.orbitPitch = focus.pitch;
        this.orbitDistance = focus.distance;
      }

      if (stationKey !== 'idle') {
        const tx = focus.playerPos.x;
        const tz = focus.playerPos.z;
        const ty = getTerrainHeight(tx, tz);
        const dist = Math.hypot(this.playerGroup.position.x - tx, this.playerGroup.position.z - tz);
        this.playerTargetPos.set(tx, ty, tz);
        if (dist > 0.6) {
          this.isPlayerWalking = true;
        }
      }
    }

    if (this.fallbackEl) {
      const sub = this.fallbackEl.querySelector('[data-role="fallback-activity"]');
      if (sub) sub.textContent = label;
    }
  }

  private handleGameEvent(evt: GameEvent, state: GameState): void {
    const isRanged =
      state.combatStyle === 'ranged_accurate' || state.combatStyle === 'longrange';
    const isMagic = state.combatStyle === 'magic_autocast';

    if (evt.kind === 'combat') {
      const hitMatch = evt.message.match(/You hit (.+?) for (\d+)/);
      if (hitMatch) {
        const dmg = Number(hitMatch[2]);
        this.hitsplatMgr.spawnHitsplat(this.enemyGroup.position, dmg, true);
        if (isRanged) {
          this.spawnProjectile('arrow', this.playerGroup.position, this.enemyGroup.position);
          soundEffects.playBowShoot();
        } else if (isMagic) {
          this.spawnProjectile('spell', this.playerGroup.position, this.enemyGroup.position);
          soundEffects.playSpellCast();
        } else {
          soundEffects.playCombatSwing();
          soundEffects.playCombatHit();
        }
        return;
      }

      if (evt.message.includes('You miss')) {
        this.hitsplatMgr.spawnHitsplat(this.enemyGroup.position, 'MISS', false);
        if (isRanged) {
          this.spawnProjectile('arrow', this.playerGroup.position, this.enemyGroup.position);
          soundEffects.playBowShoot();
        } else if (isMagic) {
          this.spawnProjectile('spell', this.playerGroup.position, this.enemyGroup.position);
          soundEffects.playSpellCast();
        } else {
          soundEffects.playCombatSwing();
          soundEffects.playCombatMiss();
        }
        return;
      }

      const enemyHitMatch = evt.message.match(/(.+?) hits you for (\d+)/);
      if (enemyHitMatch) {
        const dmg = Number(enemyHitMatch[2]);
        this.hitsplatMgr.spawnHitsplat(this.playerGroup.position, dmg, true);
        soundEffects.playCombatHit();
        return;
      }

      if (evt.message.includes('misses you')) {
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

  public getInteractiveCatalog(): Array<{ type: SceneInteraction['type']; id?: string; name?: string }> {
    return this.interactiveObjects
      .filter((entry) => entry.object !== this.enemyGroup)
      .map(({ interaction }) => ({
        type: interaction.type,
        id: interaction.id,
        name: interaction.name
      }));
  }

  public getInteractiveScreenTargets(): ScreenTargetInfo[] {
    const rect = this.container.getBoundingClientRect();
    const width = rect.width || this.container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = rect.height || this.container.clientHeight || DEFAULT_STAGE_HEIGHT;
    const left = rect.left || 0;
    const top = rect.top || 0;

    this.camera.updateMatrixWorld();
    const box = new THREE.Box3();
    const center = new THREE.Vector3();

    return this.interactiveObjects
      .filter((entry) => entry.object.visible)
      .map(({ object, interaction }) => {
        box.setFromObject(object);
        if (box.isEmpty()) {
          object.getWorldPosition(center);
        } else {
          box.getCenter(center);
        }
        const projected = center.clone().project(this.camera);
        const px = left + (projected.x * 0.5 + 0.5) * width;
        const py = top + (-projected.y * 0.5 + 0.5) * height;
        const inBounds =
          projected.z >= -1 &&
          projected.z <= 1 &&
          px >= left + 10 &&
          px <= left + width - 10 &&
          py >= top + 28 &&
          py <= top + height - 28;
        return {
          type: interaction.type,
          id: interaction.id,
          name: interaction.name,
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
      distance: this.orbitDistance,
      playerX: this.playerGroup.position.x,
      playerZ: this.playerGroup.position.z
    };
  }

  public render(deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, deltaMs / 1000));
    this.animTime += dt;

    this.waterMesh?.update(dt);
    this.hitsplatMgr.update(dt);

    // Player Movement grounded to terrain height
    if (this.isPlayerWalking) {
      const dx = this.playerTargetPos.x - this.playerGroup.position.x;
      const dz = this.playerTargetPos.z - this.playerGroup.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.08) {
        const targetRot = Math.atan2(dx, dz);
        let diff = targetRot - this.playerGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerGroup.rotation.y += diff * Math.min(1, dt * 10);

        const step = Math.min(dist, dt * 4.6);
        this.playerGroup.position.x += (dx / dist) * step;
        this.playerGroup.position.z += (dz / dist) * step;

        this.walkTime += dt;
        const baseH = getTerrainHeight(this.playerGroup.position.x, this.playerGroup.position.z);
        this.playerGroup.position.y = baseH + Math.abs(Math.sin(this.walkTime * 12)) * 0.09;
        this.swordMesh.rotation.x = Math.sin(this.walkTime * 12) * 0.25;
        this.shieldMesh.position.y = 0.88 + Math.sin(this.walkTime * 12 + Math.PI) * 0.04;
        this.shieldMesh.rotation.x = 0;
      } else {
        this.isPlayerWalking = false;
        const baseH = getTerrainHeight(this.playerGroup.position.x, this.playerGroup.position.z);
        this.playerGroup.position.y = baseH;
        this.swordMesh.rotation.x = 0;
        this.shieldMesh.position.y = 0.88;
        if (this.pendingInteraction) {
          const act = this.pendingInteraction;
          this.pendingInteraction = null;
          this.executeInteraction(act);
        }
      }
    }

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

    // Camera follow with smooth damping (in idle, preserve hero framing showing moon, keep, pond & shrine)
    const desiredCenter =
      this.currentStationKey === 'idle' && !this.isPlayerWalking
        ? STATIONS.idle.lookAt.clone()
        : new THREE.Vector3(
            this.playerGroup.position.x,
            getTerrainHeight(this.playerGroup.position.x, this.playerGroup.position.z) + 1.0,
            this.playerGroup.position.z
          );

    this.targetLookAt.lerp(desiredCenter, Math.min(1, dt * 4.5));
    this.currentLookAt.lerp(this.targetLookAt, Math.min(1, dt * 5.0));

    const desiredCamPos = this.computeOrbitCameraPos(
      this.currentLookAt,
      this.orbitYaw,
      this.orbitPitch,
      this.orbitDistance
    );
    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 5.5));
    this.camera.lookAt(this.currentLookAt);

    // Flickering warm lights & flames
    const hearthFlicker = 0.88 + Math.sin(this.animTime * 10.5) * 0.12;
    this.hearthLight.intensity = 3.4 * hearthFlicker;
    this.flameMesh.scale.set(
      0.95 + Math.sin(this.animTime * 9) * 0.08,
      0.88 + Math.sin(this.animTime * 12) * 0.2,
      0.95 + Math.cos(this.animTime * 10) * 0.08
    );

    const torchFlicker = 0.85 + Math.sin(this.animTime * 11.2 + 1.3) * 0.15;
    this.gateTorchLight.intensity = 3.0 * torchFlicker;
    for (let i = 0; i < this.sideTorchLights.length; i++) {
      this.sideTorchLights[i].intensity = 1.6 * (0.86 + Math.sin(this.animTime * 9.5 + i * 1.9) * 0.14);
    }
    for (let i = 0; i < this.torchFlames.length; i++) {
      this.torchFlames[i].scale.y = 0.88 + Math.sin(this.animTime * 14 + i * 2) * 0.22;
    }

    this.forgeLight.intensity = 3.3 * (0.9 + Math.cos(this.animTime * 8.2) * 0.1);
    this.guildWindowLight.intensity = 2.4 + Math.sin(this.animTime * 3.1) * 0.15;
    this.dockLanternLight.intensity = 2.5 + Math.sin(this.animTime * 4.5) * 0.18;

    // Shrine crystal & aura pulse
    if (this.crystalMesh) {
      this.crystalMesh.rotation.y += dt * 1.25;
      this.crystalMesh.position.y = 1.75 + Math.sin(this.animTime * 2.2) * 0.16;
      this.shrineCrystalLight.intensity = 2.4 + Math.sin(this.animTime * 3.0) * 0.4;
    }
    if (this.shrineAuraRing) {
      const auraS = 0.92 + Math.sin(this.animTime * 2.4) * 0.1;
      this.shrineAuraRing.scale.set(auraS, auraS, 1);
      (this.shrineAuraRing.material as THREE.MeshBasicMaterial).opacity =
        0.42 + Math.sin(this.animTime * 2.4) * 0.2;
    }

    // Fishing spot ripple rings
    for (let i = 0; i < this.rippleRings.length; i++) {
      const phase = (this.animTime * 0.75 + i * 0.45) % 1;
      const rScale = 0.55 + phase * 1.35;
      this.rippleRings[i].scale.set(rScale, rScale, 1);
      (this.rippleRings[i].material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.72;
    }

    // Quest marker bob & spin
    for (let i = 0; i < this.questMarkers.length; i++) {
      const qm = this.questMarkers[i];
      if (!qm.marker.visible) continue;
      qm.marker.rotation.y += dt * 1.9;
      qm.marker.position.y = qm.baseY + Math.sin(this.animTime * 3.4 + i) * 0.11;
    }

    // Idle patrol enemy animations
    for (const p of this.patrolProxies) {
      if (!p.group.visible) continue;
      const ang = this.animTime * p.speed + p.phase;
      const nx = p.homeX + Math.cos(ang) * p.radius;
      const nz = p.homeZ + Math.sin(ang * 0.9) * (p.radius * 0.7);
      const nextX = p.homeX + Math.cos(ang + 0.08) * p.radius;
      const nextZ = p.homeZ + Math.sin((ang + 0.08) * 0.9) * (p.radius * 0.7);
      p.group.position.set(nx, getTerrainHeight(nx, nz) + Math.abs(Math.sin(this.animTime * 5 + p.phase)) * 0.03, nz);
      p.group.rotation.y = Math.atan2(nextX - nx, nextZ - nz);
      if (p.tailOrClub) {
        p.tailOrClub.rotation.y = Math.sin(this.animTime * 6 + p.phase) * 0.25;
      }
    }

    // Atmospheric Particles update
    if (this.pyrefliesPoints && this.pyreflyBasePos && this.pyreflyPhases) {
      const attr = this.pyrefliesPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const ph = this.pyreflyPhases[i];
        const bx = this.pyreflyBasePos[i * 3];
        const by = this.pyreflyBasePos[i * 3 + 1];
        const bz = this.pyreflyBasePos[i * 3 + 2];
        attr.setXYZ(
          i,
          bx + Math.sin(this.animTime * 0.7 + ph) * 0.32,
          by + Math.sin(this.animTime * 0.95 + ph * 1.4) * 0.26,
          bz + Math.cos(this.animTime * 0.65 + ph) * 0.32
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
          oy + a * 3.1,
          oz + Math.cos(this.animTime * 3.5 + i) * (0.12 + a * 0.18)
        );
      }
      attr.needsUpdate = true;
    }

    // Brief 3D arrow / spell bolt projectiles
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

    // Idle Breathing or Action Animation (animates both sword and shield!)
    if (!this.isPlayerWalking) {
      const groundY = getTerrainHeight(this.playerGroup.position.x, this.playerGroup.position.z);
      if (this.currentStationKey === 'idle') {
        this.playerGroup.position.y = groundY + Math.sin(this.animTime * 2.2) * 0.025;
        this.shieldMesh.position.y = 0.88 + Math.sin(this.animTime * 2.2 + 0.6) * 0.02;
        this.shieldMesh.rotation.x = 0;
        this.shieldMesh.rotation.z = Math.sin(this.animTime * 1.4) * 0.03;
      } else if (this.currentStationKey === 'combat') {
        const swing = Math.sin(this.animTime * 6.5);
        this.swordGroup.rotation.x = -Math.abs(swing) * 0.88;
        this.swordMesh.rotation.x = -Math.abs(swing) * 0.15;
        // Defensive shield raise wobble during combat
        this.shieldMesh.position.y = 0.96 + Math.cos(this.animTime * 6.5) * 0.06;
        this.shieldMesh.rotation.x = -0.18 + Math.sin(this.animTime * 6.5) * 0.08;
        this.shieldMesh.rotation.z = 0.12;
        this.playerGroup.position.y = groundY + Math.abs(swing) * 0.055;
      } else {
        this.swordGroup.rotation.x = -Math.abs(Math.sin(this.animTime * 5.2)) * 0.45;
        this.shieldMesh.position.y = 0.86 + Math.sin(this.animTime * 5.2) * 0.03;
        this.shieldMesh.rotation.x = 0.08;
        this.playerGroup.position.y = groundY + Math.abs(Math.sin(this.animTime * 5.2)) * 0.055;
      }
    }

    // Active combat enemy animation (rat tail wiggle / goblin club swing / humanoid weapon swing)
    if (this.enemyGroup.visible) {
      const ey = getTerrainHeight(this.enemyGroup.position.x, this.enemyGroup.position.z);
      this.enemyGroup.position.y = ey + Math.abs(Math.sin(this.animTime * 4.8 + 0.8)) * 0.07;
      if (this.activeEnemyId === 'field_rat') {
        this.activeRatTail.rotation.y = Math.sin(this.animTime * 8.5) * 0.35;
      } else if (this.activeEnemyId === 'goblin_raider') {
        this.activeGoblinClub.rotation.x = Math.sin(this.animTime * 5.8) * 0.5;
      } else {
        this.enemyWeaponMesh.rotation.x = Math.sin(this.animTime * 5.5) * 0.45;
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
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.hitsplatMgr.dispose();
    this.waterMesh?.disposeWater();
    this.particleTexture?.dispose();
    this.particleTexture = null;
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
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallbackEl?.remove();
    this.fallbackEl = null;
  }
}

// Keep QUESTS_DATA referenced cleanly for validation checks if needed
export const SCENE_QUEST_IDS = QUESTS_DATA.map((q) => q.id);
