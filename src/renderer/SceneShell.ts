import * as THREE from 'three';
import { getEnemyDef } from '../data/enemiesData';
import { getCraftingRecipeDef, getGatheringNodeDef } from '../data/skillsData';
import { GameState } from '../engine/types';

export const DEFAULT_STAGE_WIDTH = 844;
export const DEFAULT_STAGE_HEIGHT = 390;
export const DEFAULT_ASPECT = DEFAULT_STAGE_WIDTH / DEFAULT_STAGE_HEIGHT;

interface StationFocus {
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
  playerPos: THREE.Vector3;
}

const STATIONS: Record<string, StationFocus> = {
  idle: {
    camPos: new THREE.Vector3(0, 6.4, 10.6),
    lookAt: new THREE.Vector3(0, 1.0, 0),
    playerPos: new THREE.Vector3(0, 0, 1.0)
  },
  combat: {
    camPos: new THREE.Vector3(2.8, 4.4, 7.6),
    lookAt: new THREE.Vector3(1.8, 1.1, -1.6),
    playerPos: new THREE.Vector3(0.4, 0, -0.4)
  },
  woodcutting: {
    camPos: new THREE.Vector3(-6.2, 4.8, 6.6),
    lookAt: new THREE.Vector3(-4.8, 1.4, -2.0),
    playerPos: new THREE.Vector3(-3.4, 0, -1.0)
  },
  mining: {
    camPos: new THREE.Vector3(6.8, 4.8, 6.2),
    lookAt: new THREE.Vector3(5.2, 0.9, -2.2),
    playerPos: new THREE.Vector3(3.8, 0, -1.2)
  },
  fishing: {
    camPos: new THREE.Vector3(-4.8, 4.6, 8.8),
    lookAt: new THREE.Vector3(-4.0, 0.4, 3.6),
    playerPos: new THREE.Vector3(-2.6, 0, 2.8)
  },
  cooking: {
    camPos: new THREE.Vector3(1.4, 3.9, 6.2),
    lookAt: new THREE.Vector3(0.0, 0.8, 0.0),
    playerPos: new THREE.Vector3(-1.0, 0, 0.5)
  },
  smithing: {
    camPos: new THREE.Vector3(5.2, 4.2, 6.0),
    lookAt: new THREE.Vector3(3.8, 0.9, 1.2),
    playerPos: new THREE.Vector3(2.5, 0, 1.5)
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

  private renderer: THREE.WebGLRenderer | null = null;
  private fallbackEl: HTMLElement | null = null;
  private playerGroup: THREE.Group;
  private enemyGroup: THREE.Group;
  private enemyBodyMat: THREE.MeshStandardMaterial;
  private hearthLight: THREE.PointLight;
  private forgeLight: THREE.PointLight;
  private flameMesh: THREE.Mesh;
  private currentStationKey = 'idle';
  private targetCamPos = STATIONS.idle.camPos.clone();
  private targetLookAt = STATIONS.idle.lookAt.clone();
  private currentLookAt = STATIONS.idle.lookAt.clone();
  private targetPlayerPos = STATIONS.idle.playerPos.clone();
  private animTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2c241d');
    this.scene.fog = new THREE.Fog('#2c241d', 16, 36);

    const width = container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = container.clientHeight || DEFAULT_STAGE_HEIGHT;
    const aspect = height > 0 ? width / height : DEFAULT_ASPECT;

    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 80);
    this.camera.position.copy(STATIONS.idle.camPos);
    this.camera.lookAt(STATIONS.idle.lookAt);

    // Warm medieval daylight & hearth lights
    const hemi = new THREE.HemisphereLight('#f2dfc2', '#3d3126', 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffd79a', 1.35);
    sun.position.set(10, 14, 9);
    this.scene.add(sun);

    this.hearthLight = new THREE.PointLight('#ff9d47', 2.4, 11);
    this.hearthLight.position.set(0, 1.8, 0);
    this.scene.add(this.hearthLight);

    this.forgeLight = new THREE.PointLight('#ff7733', 2.2, 9);
    this.forgeLight.position.set(4.3, 1.6, 1.4);
    this.scene.add(this.forgeLight);

    const built = this.buildCourtyard();
    this.playerGroup = built.playerGroup;
    this.enemyGroup = built.enemyGroup;
    this.enemyBodyMat = built.enemyBodyMat;
    this.flameMesh = built.flameMesh;

    this.hasWebGL = canCreateWebGLContext();
    if (this.hasWebGL) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(width, height, false);
        this.renderer.domElement.className = 'scene-canvas';
        this.container.appendChild(this.renderer.domElement);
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

  private buildCourtyard() {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b6257', roughness: 0.92 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#4c453d', roughness: 0.95 });
    const cobbleMat = new THREE.MeshStandardMaterial({ color: '#584f44', roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6d4c32', roughness: 0.85 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#445e31', roughness: 0.9 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#34586a',
      roughness: 0.3,
      metalness: 0.25
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#b88b3d',
      roughness: 0.4,
      metalness: 0.65
    });

    // Cobblestone ground
    const ground = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 18), cobbleMat);
    ground.position.y = -0.25;
    this.scene.add(ground);

    // Back keep wall & merlons
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 3.2, 1.2), darkStoneMat);
    backWall.position.set(0, 1.6, -7.8);
    this.scene.add(backWall);

    for (let x = -9.5; x <= 9.5; x += 2.4) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.3), stoneMat);
      merlon.position.set(x, 3.65, -7.8);
      this.scene.add(merlon);
    }

    // Side rampart stubs
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 14), darkStoneMat);
    leftWall.position.set(-10.5, 1.2, -1);
    this.scene.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 14), darkStoneMat);
    rightWall.position.set(10.5, 1.2, -1);
    this.scene.add(rightWall);

    // Gatehouse arch
    const gateL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.2, 2.0), stoneMat);
    gateL.position.set(-2.0, 2.1, -6.9);
    const gateR = gateL.clone();
    gateR.position.x = 2.0;
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 2.1), stoneMat);
    gateTop.position.set(0, 4.3, -6.9);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 0.5), woodMat);
    door.position.set(0, 1.5, -7.1);
    this.scene.add(gateL, gateR, gateTop, door);

    // Central courtyard hearth & campfire
    const hearthRing = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.35, 10), stoneMat);
    hearthRing.position.set(0, 0.17, 0);
    this.scene.add(hearthRing);

    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ff9138',
      emissive: '#d65a14',
      emissiveIntensity: 0.9,
      roughness: 0.5
    });
    const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 6), flameMat);
    flameMesh.position.set(0, 0.72, 0);
    this.scene.add(flameMesh);

    // Woodcutting grove (west)
    const addTree = (x: number, z: number, scale = 1) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.3 * scale, 1.8 * scale, 7), woodMat);
      trunk.position.set(x, 0.9 * scale, z);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.2 * scale, 2.3 * scale, 7), foliageMat);
      crown.position.set(x, 2.6 * scale, z);
      this.scene.add(trunk, crown);
    };
    addTree(-5.2, -2.5, 1.1);
    addTree(-6.9, -0.9, 0.9);
    addTree(-4.2, -4.6, 1.25);

    // Mining quarry rocks (east)
    const addOre = (x: number, z: number, color: string) => {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.85, 0),
        new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.2 })
      );
      rock.position.set(x, 0.65, z);
      rock.scale.set(1.15, 0.9, 1.0);
      this.scene.add(rock);
    };
    addOre(5.4, -2.5, '#8a6b4e'); // copper
    addOre(6.8, -1.6, '#8b9094'); // tin/iron
    addOre(5.1, -4.2, '#4d6073'); // mithril

    // Smithing forge & anvil (southeast)
    const furnace = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.1, 1.5), darkStoneMat);
    furnace.position.set(4.5, 1.05, 1.4);
    const emberSlot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 0.12), flameMat);
    emberSlot.position.set(3.64, 0.72, 1.4);
    const anvil = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.55, 0.45),
      new THREE.MeshStandardMaterial({ color: '#393d42', metalness: 0.7, roughness: 0.4 })
    );
    anvil.position.set(3.0, 0.35, 2.1);
    this.scene.add(furnace, emberSlot, anvil);

    // Fishing pond & dock (southwest)
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.1, 16), waterMat);
    pond.position.set(-5.0, 0.02, 4.2);
    const dock = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 1.1), woodMat);
    dock.position.set(-3.1, 0.18, 3.0);
    this.scene.add(pond, dock);

    // Player Knight Proxy
    const playerGroup = new THREE.Group();
    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: '#7a5e3c', roughness: 0.75 })
    );
    tunic.position.y = 0.65;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), brassMat);
    helm.position.y = 1.4;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.9, 0.14),
      new THREE.MeshStandardMaterial({ color: '#b8b2a6', metalness: 0.75, roughness: 0.3 })
    );
    blade.position.set(0.38, 1.0, 0.2);
    blade.rotation.z = -0.35;
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.1), woodMat);
    shield.position.set(-0.36, 0.88, 0.22);
    playerGroup.add(tunic, helm, blade, shield);
    playerGroup.position.copy(STATIONS.idle.playerPos);
    this.scene.add(playerGroup);

    // Enemy Proxy
    const enemyGroup = new THREE.Group();
    const enemyBodyMat = new THREE.MeshStandardMaterial({ color: '#5a7338', roughness: 0.85 });
    const enemyTorso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.55), enemyBodyMat);
    enemyTorso.position.y = 0.68;
    const enemyHead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), enemyBodyMat);
    enemyHead.position.y = 1.45;
    enemyGroup.add(enemyTorso, enemyHead);
    enemyGroup.position.set(2.4, 0, -2.0);
    enemyGroup.visible = false;
    this.scene.add(enemyGroup);

    return { playerGroup, enemyGroup, enemyBodyMat, flameMesh };
  }

  syncState(state: GameState): void {
    const task = state.activeTask;
    let stationKey = 'idle';
    let label = 'Oakhaven Courtyard';

    if (task.kind === 'combat') {
      stationKey = 'combat';
      const enemy = getEnemyDef(task.enemyId);
      label = enemy ? `Combat: ${enemy.name}` : 'Combat';
      this.enemyGroup.visible = !!state.combat && state.combat.enemyHp > 0;
      if (enemy) {
        this.enemyBodyMat.color.set(enemy.color);
      }
    } else if (task.kind === 'gathering') {
      const node = getGatheringNodeDef(task.nodeId);
      stationKey = node?.skill ?? 'woodcutting';
      label = node ? node.name : 'Gathering';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'cooking') {
      stationKey = 'cooking';
      label = 'Courtyard Hearth';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'smithing') {
      stationKey = 'smithing';
      label = 'Oakhaven Forge';
      this.enemyGroup.visible = false;
    } else if (task.kind === 'crafting') {
      const recipe = getCraftingRecipeDef(task.recipeId);
      stationKey = 'smithing';
      label = recipe ? `Crafting: ${recipe.name}` : 'Oakhaven Workbench';
      this.enemyGroup.visible = false;
    } else {
      this.enemyGroup.visible = false;
    }

    if (stationKey !== this.currentStationKey) {
      this.currentStationKey = stationKey;
      const focus = STATIONS[stationKey] ?? STATIONS.idle;
      this.targetCamPos.copy(focus.camPos);
      this.targetLookAt.copy(focus.lookAt);
      this.targetPlayerPos.copy(focus.playerPos);
    }

    if (this.fallbackEl) {
      const sub = this.fallbackEl.querySelector('[data-role="fallback-activity"]');
      if (sub) sub.textContent = label;
    }
  }

  render(deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, deltaMs / 1000));
    this.animTime += dt;

    // Gentle camera and player station lerp
    const blend = Math.min(1, dt * 4.5);
    this.camera.position.lerp(this.targetCamPos, blend);
    this.currentLookAt.lerp(this.targetLookAt, blend);
    this.camera.lookAt(this.currentLookAt);
    this.playerGroup.position.lerp(this.targetPlayerPos, blend);

    // Hearth flame & lights flicker
    const flicker = 0.88 + Math.sin(this.animTime * 9.5) * 0.12;
    this.hearthLight.intensity = 2.4 * flicker;
    this.forgeLight.intensity = 2.1 * (0.9 + Math.cos(this.animTime * 7.2) * 0.1);
    this.flameMesh.scale.y = 0.9 + Math.sin(this.animTime * 11) * 0.16;

    // Idle bobbing or task motion
    if (this.currentStationKey === 'idle') {
      this.playerGroup.rotation.y = Math.sin(this.animTime * 0.8) * 0.18;
      this.playerGroup.position.y = 0;
    } else {
      this.playerGroup.rotation.y = Math.sin(this.animTime * 6.5) * 0.25;
      this.playerGroup.position.y = Math.abs(Math.sin(this.animTime * 5)) * 0.08;
    }

    if (this.enemyGroup.visible) {
      this.enemyGroup.position.y = Math.abs(Math.sin(this.animTime * 3.8 + 1.1)) * 0.1;
    }

    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize(): void {
    const width = this.container.clientWidth || DEFAULT_STAGE_WIDTH;
    const height = this.container.clientHeight || DEFAULT_STAGE_HEIGHT;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(width, height, false);
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallbackEl?.remove();
    this.fallbackEl = null;
  }
}
