import * as THREE from 'three';
import { soundEffects } from '../audio/SoundEffects';
import { getEnemyDef } from '../data/enemiesData';
import { getCraftingRecipeDef, getGatheringNodeDef } from '../data/skillsData';
import { GameEvent, GameState } from '../engine/types';
import { HitsplatManager } from './HitsplatManager';
import { WaterMesh, createWaterMesh } from './WaterShader';

export const DEFAULT_STAGE_WIDTH = 844;
export const DEFAULT_STAGE_HEIGHT = 390;
export const DEFAULT_ASPECT = DEFAULT_STAGE_WIDTH / DEFAULT_STAGE_HEIGHT;

export interface SceneInteraction {
  type: 'combat' | 'gathering' | 'cooking' | 'smithing' | 'crafting' | 'npc' | 'move';
  id?: string;
  name?: string;
  targetPos?: THREE.Vector3;
}

interface StationFocus {
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
  playerPos: THREE.Vector3;
  yaw: number;
  pitch: number;
  distance: number;
}

const STATIONS: Record<string, StationFocus> = {
  idle: {
    camPos: new THREE.Vector3(0, 6.4, 10.6),
    lookAt: new THREE.Vector3(0, 1.0, 0),
    playerPos: new THREE.Vector3(0, 0, 1.0),
    yaw: 0.15,
    pitch: 0.52,
    distance: 9.6
  },
  combat: {
    camPos: new THREE.Vector3(2.8, 4.4, 7.6),
    lookAt: new THREE.Vector3(2.0, 1.1, -1.2),
    playerPos: new THREE.Vector3(0.6, 0, -0.6),
    yaw: 0.45,
    pitch: 0.46,
    distance: 7.8
  },
  woodcutting: {
    camPos: new THREE.Vector3(-6.2, 4.8, 6.6),
    lookAt: new THREE.Vector3(-4.8, 1.4, -2.0),
    playerPos: new THREE.Vector3(-3.4, 0, -1.0),
    yaw: -0.65,
    pitch: 0.48,
    distance: 7.2
  },
  mining: {
    camPos: new THREE.Vector3(6.8, 4.8, 6.2),
    lookAt: new THREE.Vector3(5.2, 0.9, -2.2),
    playerPos: new THREE.Vector3(3.8, 0, -1.2),
    yaw: 0.72,
    pitch: 0.48,
    distance: 7.4
  },
  fishing: {
    camPos: new THREE.Vector3(-4.8, 4.6, 8.8),
    lookAt: new THREE.Vector3(-4.0, 0.4, 3.6),
    playerPos: new THREE.Vector3(-2.6, 0, 2.8),
    yaw: -0.42,
    pitch: 0.42,
    distance: 7.6
  },
  cooking: {
    camPos: new THREE.Vector3(1.4, 3.9, 6.2),
    lookAt: new THREE.Vector3(0.0, 0.8, 0.0),
    playerPos: new THREE.Vector3(-0.9, 0, 0.5),
    yaw: 0.22,
    pitch: 0.48,
    distance: 6.8
  },
  smithing: {
    camPos: new THREE.Vector3(5.2, 4.2, 6.0),
    lookAt: new THREE.Vector3(3.8, 0.9, 1.2),
    playerPos: new THREE.Vector3(2.5, 0, 1.5),
    yaw: 0.58,
    pitch: 0.46,
    distance: 6.9
  }
};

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

export class SceneShell {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly hasWebGL: boolean;
  public onInteract?: (interaction: SceneInteraction) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private fallbackEl: HTMLElement | null = null;
  private hitsplatMgr: HitsplatManager;
  private waterMesh: WaterMesh | null = null;

  // Scene entities
  private playerGroup!: THREE.Group;
  private swordMesh!: THREE.Mesh;
  private shieldMesh!: THREE.Mesh;
  private enemyGroup!: THREE.Group;
  private enemyBodyMat!: THREE.MeshStandardMaterial;
  private enemyWeaponMesh!: THREE.Mesh;

  // Dynamic lights
  private hearthLight!: THREE.PointLight;
  private forgeLight!: THREE.PointLight;
  private dockLanternLight!: THREE.PointLight;
  private shrineCrystalLight!: THREE.PointLight;
  private flameMesh!: THREE.Mesh;
  private crystalMesh!: THREE.Mesh;

  // Interactive world meshes
  private groundMesh!: THREE.Mesh;
  private interactiveObjects: { object: THREE.Object3D; interaction: SceneInteraction }[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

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

  constructor(container: HTMLElement, onInteract?: (interaction: SceneInteraction) => void) {
    this.container = container;
    this.onInteract = onInteract;
    this.scene = new THREE.Scene();

    // Atmosphere: Rich twilight sky & exponential distance fog (captures FFX & Twilight Princess mood)
    this.scene.background = new THREE.Color('#231c26');
    this.scene.fog = new THREE.FogExp2('#231c26', 0.026);

    const width = container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = container.clientHeight || DEFAULT_STAGE_HEIGHT;
    const aspect = height > 0 ? width / height : DEFAULT_ASPECT;

    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 90);
    this.camera.position.copy(STATIONS.idle.camPos);
    this.camera.lookAt(STATIONS.idle.lookAt);

    // Warm-vs-Twilight Lighting Architecture
    // Cool twilight sky ambient
    const hemi = new THREE.HemisphereLight('#687599', '#2d242c', 0.85);
    this.scene.add(hemi);

    // Directional golden warm sun rays at (12, 16, 10)
    const sun = new THREE.DirectionalLight('#ffd79a', 1.45);
    sun.position.set(12, 16, 10);
    this.scene.add(sun);

    // Dynamic flickering point lights
    this.hearthLight = new THREE.PointLight('#ff9033', 2.6, 12);
    this.hearthLight.position.set(0, 1.6, 0);
    this.scene.add(this.hearthLight);

    this.forgeLight = new THREE.PointLight('#ff5511', 2.4, 10);
    this.forgeLight.position.set(4.6, 1.6, 1.4);
    this.scene.add(this.forgeLight);

    this.dockLanternLight = new THREE.PointLight('#e0b060', 1.9, 8);
    this.dockLanternLight.position.set(-2.0, 1.7, 3.2);
    this.scene.add(this.dockLanternLight);

    this.shrineCrystalLight = new THREE.PointLight('#66ddff', 2.2, 9);
    this.shrineCrystalLight.position.set(0, 1.8, 6.2);
    this.scene.add(this.shrineCrystalLight);

    // Hitsplat and overhead bar manager
    this.hitsplatMgr = new HitsplatManager(this.scene);

    // Build the 3D procedural world
    this.buildWorld();

    // Check WebGL availability
    this.hasWebGL = canCreateWebGLContext();
    if (this.hasWebGL) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(width, height, false);
        this.renderer.domElement.className = 'scene-canvas';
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

  private mountFallback(): void {
    const fallback = document.createElement('div');
    fallback.className = 'scene-fallback';
    fallback.innerHTML =
      '<div class="scene-fallback-title">Keep of Oakhaven</div>' +
      '<div class="scene-fallback-sub" data-role="fallback-activity">Courtyard Watch</div>';
    this.container.appendChild(fallback);
    this.fallbackEl = fallback;
  }

  private buildWorld(): void {
    // Shared stylized materials
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#433c37', roughness: 0.94 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#5e554d', roughness: 0.9 });
    const cobbleMat = new THREE.MeshStandardMaterial({ color: '#4f473e', roughness: 0.95 });
    const grassMat = new THREE.MeshStandardMaterial({ color: '#3f5627', roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3e27', roughness: 0.85 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#3d2919', roughness: 0.9 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#274223', roughness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.7, roughness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#a3a9b2', metalness: 0.8, roughness: 0.3 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2c2e33', metalness: 0.75, roughness: 0.45 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ff8426',
      emissive: '#d64d0a',
      emissiveIntensity: 1.1,
      roughness: 0.4
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.4
    });

    // 1. Cobblestone Ground & Terrain (Interactive Ground for Tap-to-Move)
    const ground = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 22), cobbleMat);
    ground.position.y = -0.3;
    this.scene.add(ground);
    this.groundMesh = ground;

    // 2. Grassy Knolls & Courtyard Elevation
    const knollWest = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.4, 12), grassMat);
    knollWest.position.set(-7.2, -0.05, -2.6);
    this.scene.add(knollWest);

    const knollEast = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 0.4, 12), grassMat);
    knollEast.position.set(7.4, -0.05, -2.8);
    this.scene.add(knollEast);

    // 3. Keep Walls & Gatehouse (North)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 3.8, 1.4), darkStoneMat);
    backWall.position.set(0, 1.9, -8.6);
    this.scene.add(backWall);

    // Merlons and Battlements
    for (let x = -11.5; x <= 11.5; x += 2.3) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.5), stoneMat);
      merlon.position.set(x, 4.3, -8.6);
      this.scene.add(merlon);
    }

    // Side Rampart Walls
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.0, 18), darkStoneMat);
    leftWall.position.set(-12.4, 1.5, -0.4);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.0, 18), darkStoneMat);
    rightWall.position.set(12.4, 1.5, -0.4);
    this.scene.add(leftWall, rightWall);

    // Corner Watchtowers
    const makeTower = (x: number, z: number) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 5.8, 10), stoneMat);
      tower.position.set(x, 2.9, z);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.6, 10), darkWoodMat);
      roof.position.set(x, 7.1, z);
      this.scene.add(tower, roof);
    };
    makeTower(-12.2, -8.6);
    makeTower(12.2, -8.6);

    // Gatehouse with Arched Entry & Oak Doors
    const gateL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4.8, 2.2), stoneMat);
    gateL.position.set(-2.2, 2.4, -7.6);
    const gateR = gateL.clone();
    gateR.position.x = 2.2;
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.3, 2.3), stoneMat);
    gateTop.position.set(0, 5.0, -7.6);
    const gateDoors = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.6, 0.4), darkWoodMat);
    gateDoors.position.set(0, 1.8, -7.8);
    this.scene.add(gateL, gateR, gateTop, gateDoors);

    // 4. Central Courtyard Hearth & Campfire (Cooking Station)
    const hearthGroup = new THREE.Group();
    const hearthRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.4, 12), stoneMat);
    hearthRing.position.set(0, 0.2, 0);
    const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 7), flameMat);
    flameMesh.position.set(0, 0.85, 0);
    this.flameMesh = flameMesh;

    // Cooking Spit / Tripod
    const spitL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), ironMat);
    spitL.position.set(-0.65, 0.8, 0);
    spitL.rotation.z = -0.15;
    const spitR = spitL.clone();
    spitR.position.x = 0.65;
    spitR.rotation.z = 0.15;
    const spitBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), ironMat);
    spitBar.rotation.z = Math.PI / 2;
    spitBar.position.set(0, 1.45, 0);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.35, 8), ironMat);
    pot.position.set(0, 1.15, 0);

    hearthGroup.add(hearthRing, flameMesh, spitL, spitR, spitBar, pot);
    this.scene.add(hearthGroup);
    this.registerInteractive(hearthGroup, {
      type: 'cooking',
      id: 'cook_shrimp',
      name: 'Courtyard Hearth'
    });

    // 5. Whisperwood Grove (Woodcutting Trees - West)
    const groveGroup = new THREE.Group();
    const makePine = (x: number, z: number, scale = 1, nodeId = 'tree_normal', name = 'Normal Tree') => {
      const treeGroup = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25 * scale, 0.34 * scale, 1.8 * scale, 7),
        woodMat
      );
      trunk.position.set(x, 0.9 * scale, z);

      // Multi-tier foliage cones (Zelda Twilight Princess stylized style)
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.35 * scale, 1.6 * scale, 7), pineMat);
      c1.position.set(x, 2.1 * scale, z);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.05 * scale, 1.4 * scale, 7), pineMat);
      c2.position.set(x, 3.0 * scale, z);
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.7 * scale, 1.2 * scale, 7), pineMat);
      c3.position.set(x, 3.8 * scale, z);

      treeGroup.add(trunk, c1, c2, c3);
      groveGroup.add(treeGroup);
      this.registerInteractive(treeGroup, {
        type: 'gathering',
        id: nodeId,
        name
      });
    };
    makePine(-5.6, -2.8, 1.1, 'tree_normal', 'Normal Tree');
    makePine(-7.8, -1.2, 0.95, 'tree_oak', 'Oak Tree');
    makePine(-4.6, -5.2, 1.25, 'tree_willow', 'Willow Tree');
    this.scene.add(groveGroup);

    // 6. Quarry Mining Outcrop (Mining Rocks - East)
    const quarryGroup = new THREE.Group();
    const makeOreRock = (x: number, z: number, color: string, nodeId: string, name: string) => {
      const rockGroup = new THREE.Group();
      const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), stoneMat);
      baseRock.position.set(x, 0.65, z);
      baseRock.scale.set(1.2, 0.85, 1.1);

      // Mineral ore crystals embedded in rock
      const oreMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.65
      });
      const vein1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), oreMat);
      vein1.position.set(x + 0.25, 0.9, z + 0.2);
      const vein2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), oreMat);
      vein2.position.set(x - 0.25, 0.75, z - 0.25);

      rockGroup.add(baseRock, vein1, vein2);
      quarryGroup.add(rockGroup);
      this.registerInteractive(rockGroup, {
        type: 'gathering',
        id: nodeId,
        name
      });
    };
    makeOreRock(5.6, -2.6, '#b45309', 'ore_copper', 'Copper Rock');
    makeOreRock(7.2, -1.4, '#94a3b8', 'ore_tin', 'Tin Rock');
    makeOreRock(5.4, -4.6, '#38bdf8', 'ore_iron', 'Iron Rock');
    this.scene.add(quarryGroup);

    // 7. Blacksmith Pavilion, Forge & Anvil (Smithing - East)
    const smithGroup = new THREE.Group();
    const furnace = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 1.8), darkStoneMat);
    furnace.position.set(4.8, 1.3, 1.5);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 1.2), darkStoneMat);
    chimney.position.set(4.8, 3.4, 1.5);

    const emberSlot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.2), flameMat);
    emberSlot.position.set(3.8, 0.85, 1.5);

    // Anvil on wooden stump
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.55, 8), woodMat);
    stump.position.set(2.9, 0.28, 2.1);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 0.4), ironMat);
    anvil.position.set(2.9, 0.65, 2.1);

    // Water trough
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 1.2), woodMat);
    trough.position.set(4.6, 0.25, 3.0);

    smithGroup.add(furnace, chimney, emberSlot, stump, anvil, trough);
    this.scene.add(smithGroup);
    this.registerInteractive(smithGroup, {
      type: 'smithing',
      id: 'smith_bronze_bar',
      name: 'Oakhaven Forge'
    });

    // 8. Fishing Pond, Dock & Animated Water Shader (Southwest)
    const dockGroup = new THREE.Group();
    // Custom animated water shader mesh
    this.waterMesh = createWaterMesh({
      width: 8.5,
      depth: 6.5,
      segments: 28,
      deepColor: '#103b57',
      shallowColor: '#22d3ee',
      foamColor: '#d4f1f4'
    });
    this.waterMesh.position.set(-6.2, 0.04, 4.4);
    this.scene.add(this.waterMesh);

    // Wooden dock pier
    const dock = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 1.5), woodMat);
    dock.position.set(-3.2, 0.22, 3.2);

    // Dock Pilings
    const piling1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 7), darkWoodMat);
    piling1.position.set(-4.7, 0.2, 2.6);
    const piling2 = piling1.clone();
    piling2.position.set(-4.7, 0.2, 3.8);

    // Dock Lantern Post
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), darkWoodMat);
    lanternPost.position.set(-2.0, 0.9, 3.2);
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.35, 6),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.0 })
    );
    lanternGlass.position.set(-2.0, 1.7, 3.2);

    dockGroup.add(dock, piling1, piling2, lanternPost, lanternGlass);
    this.scene.add(dockGroup);
    this.registerInteractive(dockGroup, {
      type: 'gathering',
      id: 'fish_shrimp',
      name: 'Fishing Pier'
    });

    // 9. Ancient Magic Shrine (South)
    const shrineGroup = new THREE.Group();
    const shrineBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.35, 8), stoneMat);
    shrineBase.position.set(0, 0.18, 6.2);

    // 4 rune obelisks
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const ox = Math.cos(angle) * 1.6;
      const oz = Math.sin(angle) * 1.6;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 0.3), darkStoneMat);
      pillar.position.set(ox, 0.85, 6.2 + oz);
      shrineGroup.add(pillar);
    }

    // Floating rotating crystal
    const crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
    crystalMesh.position.set(0, 1.65, 6.2);
    this.crystalMesh = crystalMesh;
    shrineGroup.add(shrineBase, crystalMesh);
    this.scene.add(shrineGroup);
    this.registerInteractive(shrineGroup, {
      type: 'npc',
      id: 'veylan',
      name: 'Scholar Veylan (Ancient Shrine)'
    });

    // 10. Merchant Stall & Canopy (Southwest)
    const stallGroup = new THREE.Group();
    const stallCounter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), woodMat);
    stallCounter.position.set(4.2, 0.45, 5.6);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.8 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 1.4), canopyMat);
    canopy.position.set(4.2, 2.1, 5.6);
    canopy.rotation.x = 0.15;
    const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 6), darkWoodMat);
    postA.position.set(3.0, 1.05, 5.1);
    const postB = postA.clone();
    postB.position.set(5.4, 1.05, 5.1);
    stallGroup.add(stallCounter, canopy, postA, postB);
    this.scene.add(stallGroup);
    this.registerInteractive(stallGroup, {
      type: 'npc',
      id: 'greta',
      name: 'Merchant Greta'
    });

    // 11. Interactive NPCs (Aldric & Torin proxies in world)
    const npcTorin = this.createNpcProxy('#475569', '#334155');
    npcTorin.position.set(2.0, 0, 1.0);
    this.scene.add(npcTorin);
    this.registerInteractive(npcTorin, {
      type: 'npc',
      id: 'torin',
      name: 'Warden Torin'
    });

    const npcAldric = this.createNpcProxy('#1d4ed8', '#eab308');
    npcAldric.position.set(-1.8, 0, -5.2);
    this.scene.add(npcAldric);
    this.registerInteractive(npcAldric, {
      type: 'npc',
      id: 'aldric',
      name: 'Captain Aldric'
    });

    // 12. Tap-to-Move Animated Destination Ring
    const ringGeo = new THREE.RingGeometry(0.25, 0.48, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.destRing = new THREE.Mesh(ringGeo, ringMat);
    this.destRing.position.set(0, 0.03, 0);
    this.destRing.visible = false;
    this.scene.add(this.destRing);

    // 13. Stylized Player Knight Proxy
    this.buildPlayerKnight(woodMat, goldMat, steelMat);

    // 14. Stylized Enemy Proxy
    this.buildEnemy(ironMat);
  }

  private registerInteractive(object: THREE.Object3D, interaction: SceneInteraction): void {
    this.interactiveObjects.push({ object, interaction });
  }

  private createNpcProxy(robeColor: string, trimColor: string): THREE.Group {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.35, 1.1, 8), robeMat);
    body.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), trimMat);
    head.position.y = 1.35;

    group.add(body, head);
    return group;
  }

  private buildPlayerKnight(
    woodMat: THREE.Material,
    goldMat: THREE.Material,
    steelMat: THREE.Material
  ): void {
    const playerGroup = new THREE.Group();

    // Surcoat & Breastplate
    const tunicMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.75 });
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.05, 8), tunicMat);
    tunic.position.y = 0.65;

    // Helm with Crest
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), steelMat);
    helm.position.y = 1.42;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.36), goldMat);
    crest.position.set(0, 1.62, 0);

    // Pauldrons (Shoulders)
    const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), steelMat);
    pauldronL.position.set(-0.38, 1.1, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.38;

    // Longsword
    const swordGroup = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.12), steelMat);
    blade.position.y = 0.55;
    const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.1), goldMat);
    crossguard.position.y = 0.1;
    swordGroup.add(blade, crossguard);
    swordGroup.position.set(0.42, 0.85, 0.2);
    swordGroup.rotation.z = -0.3;
    this.swordMesh = blade;

    // Shield
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.08), woodMat);
    shield.position.set(-0.38, 0.88, 0.22);
    this.shieldMesh = shield;

    playerGroup.add(tunic, helm, crest, pauldronL, pauldronR, swordGroup, shield);
    playerGroup.position.copy(STATIONS.idle.playerPos);
    this.scene.add(playerGroup);
    this.playerGroup = playerGroup;
  }

  private buildEnemy(ironMat: THREE.Material): void {
    const enemyGroup = new THREE.Group();
    this.enemyBodyMat = new THREE.MeshStandardMaterial({ color: '#5a7338', roughness: 0.85 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 0.55), this.enemyBodyMat);
    torso.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), this.enemyBodyMat);
    head.position.y = 1.5;

    // Spiked Club / Blade
    const weapon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 6), ironMat);
    weapon.position.set(0.5, 0.9, 0.2);
    weapon.rotation.z = -0.4;
    this.enemyWeaponMesh = weapon;

    enemyGroup.add(torso, head, weapon);
    enemyGroup.position.set(2.4, 0, -2.0);
    enemyGroup.visible = false;
    this.scene.add(enemyGroup);
    this.enemyGroup = enemyGroup;

    this.registerInteractive(enemyGroup, {
      type: 'combat',
      id: 'goblin_fighter',
      name: 'Goblin Fighter'
    });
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
      if (!this.isPointerDown) return;
      const dx = e.clientX - this.pointerStartX;
      const dy = e.clientY - this.pointerStartY;

      if (Math.hypot(dx, dy) > 7) {
        this.isDragging = true;
        this.lastUserOrbitTime = performance.now();
        const deltaX = e.clientX - this.lastPointerX;
        const deltaY = e.clientY - this.lastPointerY;

        this.orbitYaw -= deltaX * 0.007;
        this.orbitPitch = Math.max(0.22, Math.min(1.25, this.orbitPitch + deltaY * 0.006));
      }

      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    const finishPointer = (e: PointerEvent) => {
      if (this.isPointerDown && !this.isDragging) {
        this.handleTap(e.clientX, e.clientY);
      }
      this.isPointerDown = false;
      this.isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Safe no-op
      }
    };

    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);

    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        this.lastUserOrbitTime = performance.now();
        this.orbitDistance = Math.max(4.5, Math.min(17.0, this.orbitDistance + e.deltaY * 0.012));
      },
      { passive: false }
    );
  }

  private handleTap(clientX: number, clientY: number): void {
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 1. Check Raycast vs Interactive Objects
    const interactiveRoots = this.interactiveObjects.map((item) => item.object);
    const intersects = this.raycaster.intersectObjects(interactiveRoots, true);

    if (intersects.length > 0) {
      const hitObj = intersects[0].object;
      const hitPoint = intersects[0].point;

      const found = this.interactiveObjects.find((item) => {
        let cur: THREE.Object3D | null = hitObj;
        while (cur) {
          if (cur === item.object) return true;
          cur = cur.parent;
        }
        return false;
      });

      if (found) {
        soundEffects.playUiClick();
        this.triggerInteraction(found.interaction, hitPoint);
        return;
      }
    }

    // 2. Check Raycast vs Ground (Tap-to-Move)
    const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      soundEffects.playUiClick();
      this.moveToPosition(pt.x, pt.z);
    }
  }

  public moveToPosition(x: number, z: number): void {
    // Clamp movement inside keep walls
    const clampedX = Math.max(-10.5, Math.min(10.5, x));
    const clampedZ = Math.max(-7.5, Math.min(7.5, z));

    this.playerTargetPos.set(clampedX, 0, clampedZ);
    this.isPlayerWalking = true;
    this.pendingInteraction = null;

    // Show golden destination ring
    this.destRing.position.set(clampedX, 0.04, clampedZ);
    this.destRing.scale.set(0.15, 0.15, 0.15);
    this.destRing.visible = true;
    this.destRingTimer = 0;

    this.onInteract?.({
      type: 'move',
      targetPos: this.playerTargetPos.clone()
    });
  }

  private triggerInteraction(interaction: SceneInteraction, hitPoint: THREE.Vector3): void {
    // Show destination ring near the interaction point
    this.destRing.position.set(hitPoint.x, 0.04, hitPoint.z);
    this.destRing.scale.set(0.2, 0.2, 0.2);
    this.destRing.visible = true;
    this.destRingTimer = 0;

    // Move player toward interaction target
    const dist = this.playerGroup.position.distanceTo(hitPoint);
    if (dist > 1.8) {
      const dir = hitPoint.clone().sub(this.playerGroup.position).normalize();
      const walkTo = hitPoint.clone().sub(dir.multiplyScalar(1.2));
      this.playerTargetPos.set(walkTo.x, 0, walkTo.z);
      this.isPlayerWalking = true;
      this.pendingInteraction = interaction;
    } else {
      // Already nearby, trigger immediately
      this.executeInteraction(interaction);
    }
  }

  private executeInteraction(interaction: SceneInteraction): void {
    this.onInteract?.(interaction);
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
      this.enemyGroup.visible = !!state.combat && state.combat.enemyHp > 0;
      if (enemy) {
        this.enemyBodyMat.color.set(enemy.color);
      }
    } else if (task.kind === 'gathering') {
      isGatherOrArtisan = true;
      ticksElapsed = task.ticksElapsed;
      ticksRequired = task.ticksRequired;
      const node = getGatheringNodeDef(task.nodeId);
      stationKey = node?.skill ?? 'woodcutting';
      label = node ? node.name : 'Gathering';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'cooking') {
      isGatherOrArtisan = true;
      ticksElapsed = task.ticksElapsed;
      ticksRequired = task.ticksRequired;
      stationKey = 'cooking';
      label = 'Courtyard Hearth';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'smithing') {
      isGatherOrArtisan = true;
      ticksElapsed = task.ticksElapsed;
      ticksRequired = task.ticksRequired;
      stationKey = 'smithing';
      label = 'Oakhaven Forge';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'crafting') {
      isGatherOrArtisan = true;
      ticksElapsed = task.ticksElapsed;
      ticksRequired = task.ticksRequired;
      const recipe = getCraftingRecipeDef(task.recipeId);
      stationKey = 'smithing';
      label = recipe ? `Crafting: ${recipe.name}` : 'Oakhaven Workbench';
      this.enemyGroup.visible = false;
    } else {
      this.enemyGroup.visible = false;
    }

    // Process new combat & skill events to spawn floating hitsplats and sound effects
    if (state.events && state.events.length > 0) {
      for (const evt of state.events) {
        if (evt.id > this.lastEventId) {
          this.lastEventId = evt.id;
          this.handleGameEvent(evt, state);
        }
      }
    }

    // Update overhead bars
    this.hitsplatMgr.updatePlayerProgress(
      this.playerGroup.position,
      isGatherOrArtisan,
      label,
      ticksElapsed,
      ticksRequired
    );

    const inCombat = !!state.combat && state.combat.enemyHp > 0;
    const enemyDef = state.combat ? getEnemyDef(state.combat.enemyId) : undefined;
    this.hitsplatMgr.updateEnemyHealth(
      this.enemyGroup.position,
      inCombat,
      enemyDef?.name ?? 'Enemy',
      state.combat?.enemyHp ?? 0,
      enemyDef?.maxHp ?? 1
    );

    // Station focus mode transitions
    if (stationKey !== this.currentStationKey) {
      this.currentStationKey = stationKey;
      const focus = STATIONS[stationKey] ?? STATIONS.idle;
      this.targetLookAt.copy(focus.lookAt);

      // Only bias camera orbit if user hasn't engaged in manual orbiting recently
      const timeSinceOrbit = performance.now() - this.lastUserOrbitTime;
      if (timeSinceOrbit > 6000) {
        this.orbitYaw = focus.yaw;
        this.orbitPitch = focus.pitch;
        this.orbitDistance = focus.distance;
      }

      if (!this.isPlayerWalking) {
        this.playerTargetPos.copy(focus.playerPos);
      }
    }

    if (this.fallbackEl) {
      const sub = this.fallbackEl.querySelector('[data-role="fallback-activity"]');
      if (sub) sub.textContent = label;
    }
  }

  private handleGameEvent(evt: GameEvent, state: GameState): void {
    if (evt.kind === 'combat') {
      const hitMatch = evt.message.match(/You hit (.+?) for (\d+)/);
      if (hitMatch) {
        const dmg = Number(hitMatch[2]);
        this.hitsplatMgr.spawnHitsplat(this.enemyGroup.position, dmg, true);
        soundEffects.playCombatHit();
        return;
      }

      if (evt.message.includes('You miss')) {
        this.hitsplatMgr.spawnHitsplat(this.enemyGroup.position, 'MISS', false);
        soundEffects.playCombatMiss();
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

    if (evt.kind === 'skill') {
      if (evt.message.includes('level is now')) {
        soundEffects.playLevelUpFanfare();
      } else if (state.activeTask.kind === 'gathering') {
        const node = getGatheringNodeDef(state.activeTask.nodeId);
        if (node?.skill === 'woodcutting') soundEffects.playWoodcutChop();
        else if (node?.skill === 'mining') soundEffects.playMinePickaxeClink();
        else if (node?.skill === 'fishing') soundEffects.playFishSplash();
      } else if (state.activeTask.kind === 'cooking') {
        soundEffects.playCookingSizzle();
      } else if (state.activeTask.kind === 'smithing') {
        soundEffects.playSmithAnvilClink();
      } else if (state.activeTask.kind === 'crafting') {
        soundEffects.playCraftTick();
      }
    }

    if (evt.kind === 'quest' && evt.message.includes('Quest Complete')) {
      soundEffects.playQuestFanfare();
    }

    if (evt.kind === 'loot' && (evt.message.includes('Coins') || evt.message.includes('coins'))) {
      soundEffects.playCoinPickupChime();
    }
  }

  public render(deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, deltaMs / 1000));
    this.animTime += dt;

    // Update animated water shader
    this.waterMesh?.update(dt);

    // Update hitsplats and overhead status bars
    this.hitsplatMgr.update(dt);

    // Player Movement (Tap-to-move navigation)
    if (this.isPlayerWalking) {
      const dx = this.playerTargetPos.x - this.playerGroup.position.x;
      const dz = this.playerTargetPos.z - this.playerGroup.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.08) {
        const targetRot = Math.atan2(dx, dz);
        this.playerGroup.rotation.y = THREE.MathUtils.lerp(
          this.playerGroup.rotation.y,
          targetRot,
          dt * 10
        );

        const step = Math.min(dist, dt * 4.4);
        this.playerGroup.position.x += (dx / dist) * step;
        this.playerGroup.position.z += (dz / dist) * step;

        this.walkTime += dt;
        this.playerGroup.position.y = Math.abs(Math.sin(this.walkTime * 12)) * 0.09;
        this.swordMesh.rotation.x = Math.sin(this.walkTime * 12) * 0.3;
      } else {
        this.isPlayerWalking = false;
        this.playerGroup.position.y = 0;
        this.swordMesh.rotation.x = 0;
        if (this.pendingInteraction) {
          const act = this.pendingInteraction;
          this.pendingInteraction = null;
          this.executeInteraction(act);
        }
      }
    }

    // Animate Destination Ring
    if (this.destRing.visible) {
      this.destRingTimer += dt;
      const ringScale = Math.min(1.0, 0.2 + this.destRingTimer * 3.5);
      this.destRing.scale.set(ringScale, ringScale, ringScale);
      this.destRing.rotation.z += dt * 2.5;

      const fade = Math.max(0, 0.9 - this.destRingTimer * 0.65);
      (this.destRing.material as THREE.MeshBasicMaterial).opacity = fade;
      if (this.destRingTimer >= 1.4 || !this.isPlayerWalking) {
        this.destRing.visible = false;
      }
    }

    // Camera follow player position with smooth damping
    const followOffset = new THREE.Vector3(0, 1.0, 0);
    const targetCenter = this.playerGroup.position.clone().add(followOffset);
    this.targetLookAt.lerp(targetCenter, Math.min(1, dt * 5.0));
    this.currentLookAt.lerp(this.targetLookAt, Math.min(1, dt * 5.0));

    // Spherical Orbital Camera Positioning
    const cx =
      this.currentLookAt.x +
      Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDistance;
    const cy = this.currentLookAt.y + Math.sin(this.orbitPitch) * this.orbitDistance;
    const cz =
      this.currentLookAt.z +
      Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDistance;

    const desiredCamPos = new THREE.Vector3(cx, cy, cz);
    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 5.5));
    this.camera.lookAt(this.currentLookAt);

    // Flickering Dynamic Point Lights
    const hearthFlicker = 0.88 + Math.sin(this.animTime * 10.5) * 0.12;
    this.hearthLight.intensity = 2.6 * hearthFlicker;
    this.flameMesh.scale.y = 0.9 + Math.sin(this.animTime * 12) * 0.18;

    const forgeFlicker = 0.9 + Math.cos(this.animTime * 8.2) * 0.1;
    this.forgeLight.intensity = 2.4 * forgeFlicker;

    this.dockLanternLight.intensity = 1.9 + Math.sin(this.animTime * 4.5) * 0.15;

    // Shrine Crystal Pulsing & Floating Rotation
    if (this.crystalMesh) {
      this.crystalMesh.rotation.y += dt * 1.2;
      this.crystalMesh.position.y = 1.65 + Math.sin(this.animTime * 2.2) * 0.14;
      this.shrineCrystalLight.intensity = 2.2 + Math.sin(this.animTime * 3.0) * 0.35;
    }

    // Idle Breathing or Task Action Animation
    if (!this.isPlayerWalking) {
      if (this.currentStationKey === 'idle') {
        this.playerGroup.position.y = Math.sin(this.animTime * 2.2) * 0.02;
      } else if (this.currentStationKey === 'combat') {
        // Combat slash animation
        this.swordMesh.rotation.x = -Math.abs(Math.sin(this.animTime * 6.5)) * 0.9;
        this.playerGroup.position.y = Math.abs(Math.sin(this.animTime * 6.5)) * 0.06;
      } else {
        // Gathering / Artisan rhythmic work motion
        this.playerGroup.rotation.y += Math.sin(this.animTime * 5.0) * 0.005;
        this.playerGroup.position.y = Math.abs(Math.sin(this.animTime * 5.5)) * 0.07;
      }
    }

    // Enemy Animation
    if (this.enemyGroup.visible) {
      this.enemyGroup.position.y = Math.abs(Math.sin(this.animTime * 4.2 + 0.8)) * 0.08;
      this.enemyWeaponMesh.rotation.x = Math.sin(this.animTime * 5.5) * 0.45;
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
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallbackEl?.remove();
    this.fallbackEl = null;
  }
}
