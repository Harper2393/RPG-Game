import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem, WalkableDeck } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import { NavGrid, NavWaypoint, pickWanderTarget, rotateYawToward } from './NavGrid';
import { applyTwilightShader } from '../renderer/TwilightShader';
import { createSculptedMonster, animateSculptedMonster } from './fantasyCharacters';
import { disposeObject3D } from './fantasyTerrain';
import type { ArticulatedMonsterRig } from '../renderer/ActorModels';
import type { EnemyDef } from '../engine/types';
import { getEnemyDef } from '../data/enemiesData';
import {
  createIronBandedBarrel,
  createIronBandedCrate,
  createIronBandedCrateStack
} from './fantasyAssets';

// ---------------------------------------------------------------------------
// Clean Exports & World Coordinates
// ---------------------------------------------------------------------------
export const CELLAR_OFFSET_X = 500;
export const CELLAR_OFFSET_Y = -18;
export const CELLAR_OFFSET_Z = 500;
export const CELLAR_BOUNDS = { minX: 490, maxX: 510, minZ: 491, maxZ: 509 };
export const KEEP_TRAPDOOR_POS = { x: -7.0, y: 0.0, z: 3.5 };
export const KEEP_EXIT_POS = { x: -6.0, y: 0.0, z: 3.5 };
export const CELLAR_SPAWN_POS = { x: 500.0, y: -18.0, z: 494.0 };
export const CELLAR_LADDER_POS = { x: 500.0, y: -18.0, z: 493.2 };

const RAT_MIN_X = 493.0;
const RAT_MAX_X = 507.0;
const RAT_MIN_Z = 494.0;
const RAT_MAX_Z = 506.0;

export function isPointInCellar(x: number, z: number): boolean {
  return (
    x >= CELLAR_BOUNDS.minX &&
    x <= CELLAR_BOUNDS.maxX &&
    z >= CELLAR_BOUNDS.minZ &&
    z <= CELLAR_BOUNDS.maxZ
  );
}

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------
export interface OakhavenCellarOptions {
  scene: THREE.Scene;
  textures: ProceduralTextureLibrary;
  worldCollision: WorldCollisionSystem;
  registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => void;
  createSculptedMonster?: (
    enemyId: string,
    enemyDef: EnemyDef,
    textures: ProceduralTextureLibrary
  ) => ArticulatedMonsterRig;
}

export interface CellarSconce {
  group: THREE.Group;
  light: THREE.PointLight;
  flameMesh: THREE.Mesh;
  baseIntensity: number;
  phase: number;
}

export interface CellarRatEntity {
  rig: ArticulatedMonsterRig;
  spawnId: string;
  homeX: number;
  homeZ: number;
  curX: number;
  curZ: number;
  facingYaw: number;
  movePhase: number;
  isMoving: boolean;
  navPath: NavWaypoint[] | null;
  navPathIdx: number;
  wanderCooldown: number;
  speed: number;
  wanderRadius: number;
}

export interface OakhavenCellarInstance {
  group: THREE.Group;
  trapdoorGroup: THREE.Group;
  cellarNavGrid: NavGrid;
  rats: CellarRatEntity[];
  sconces: CellarSconce[];
  update: (dt: number, animTime: number, playerPos?: THREE.Vector3) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Shadow Marking Helper
// ---------------------------------------------------------------------------
function markShadow<T extends THREE.Object3D>(obj: T, cast = true, receive = true): T {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

// ---------------------------------------------------------------------------
// Open-Top Beam Geometry Helper
// ---------------------------------------------------------------------------
function createOpenTopBeamGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BufferGeometry {
  const rawBox = new THREE.BoxGeometry(width, height, depth);
  const nonIndexed = rawBox.toNonIndexed();
  rawBox.dispose();

  const posAttr = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = nonIndexed.getAttribute('normal') as THREE.BufferAttribute;
  const uvAttr = nonIndexed.getAttribute('uv') as THREE.BufferAttribute;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < normAttr.count; i += 3) {
    const avgNormalY = (normAttr.getY(i) + normAttr.getY(i + 1) + normAttr.getY(i + 2)) / 3;
    if (avgNormalY > 0.5) {
      continue;
    }
    for (let v = 0; v < 3; v++) {
      const idx = i + v;
      positions.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
      normals.push(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx));
      uvs.push(uvAttr.getX(idx), uvAttr.getY(idx));
    }
  }

  nonIndexed.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// Builder Function
// ---------------------------------------------------------------------------
export function buildOakhavenCellar(opts: OakhavenCellarOptions): OakhavenCellarInstance {
  const { scene, textures, worldCollision, registerInteractive } = opts;
  const monsterFactory = opts.createSculptedMonster ?? createSculptedMonster;

  const cellarGroup = new THREE.Group();
  cellarGroup.name = 'oakhaven_cellar_root';

  const sconces: CellarSconce[] = [];
  const rats: CellarRatEntity[] = [];

  // =========================================================================
  // 1. Materials with Twilight Aesthetic
  // =========================================================================
  const cobbleMaps = textures.getRepeat('cobble', 6, 5);
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#4a4641',
    roughness: 0.88,
    metalness: 0.04,
    map: cobbleMaps.map,
    normalMap: cobbleMaps.normalMap,
    roughnessMap: cobbleMaps.roughnessMap
  });
  applyTwilightShader(floorMat, { rimStrength: 0.28, shadowStrength: 0.45 });

  const masonryMaps = textures.getRepeat('masonry', 6, 2.5);
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#555049',
    roughness: 0.9,
    metalness: 0.04,
    map: masonryMaps.map,
    normalMap: masonryMaps.normalMap,
    roughnessMap: masonryMaps.roughnessMap
  });
  applyTwilightShader(wallMat, { rimStrength: 0.32, shadowStrength: 0.48 });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: '#322f2b',
    roughness: 0.86,
    metalness: 0.06
  });
  applyTwilightShader(darkStoneMat, { rimStrength: 0.3, shadowStrength: 0.5 });

  const timberMaps = textures.getRepeat('timber', 4, 1);
  const timberMat = new THREE.MeshStandardMaterial({
    color: '#463220',
    roughness: 0.84,
    metalness: 0.04,
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    roughnessMap: timberMaps.roughnessMap
  });
  applyTwilightShader(timberMat, { rimStrength: 0.3, shadowStrength: 0.42 });

  const rafterMat = new THREE.MeshStandardMaterial({
    color: timberMat.color.getHex(),
    roughness: timberMat.roughness,
    metalness: timberMat.metalness,
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    roughnessMap: timberMaps.roughnessMap,
    side: THREE.FrontSide
  });
  applyTwilightShader(rafterMat, { rimStrength: 0.3, shadowStrength: 0.42 });

  const ladderWoodMat = new THREE.MeshStandardMaterial({
    color: '#7a5633',
    emissive: '#2a1708',
    emissiveIntensity: 0.22,
    roughness: 0.78,
    metalness: 0.04,
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    roughnessMap: timberMaps.roughnessMap
  });
  applyTwilightShader(ladderWoodMat, { rimStrength: 0.34, shadowStrength: 0.36 });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#242429',
    roughness: 0.46,
    metalness: 0.82
  });
  applyTwilightShader(ironMat, { rimStrength: 0.45, shadowStrength: 0.38 });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: '#302216',
    roughness: 0.92,
    metalness: 0.02,
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    side: THREE.FrontSide
  });
  applyTwilightShader(ceilingMat, { rimStrength: 0.2, shadowStrength: 0.3 });

  const flameMat = new THREE.MeshBasicMaterial({
    color: '#ff8a1a'
  });

  const emberMat = new THREE.MeshBasicMaterial({
    color: '#ffbe4d'
  });

  // Provision materials
  const breadMat = new THREE.MeshStandardMaterial({
    color: '#b3783a',
    roughness: 0.85
  });
  applyTwilightShader(breadMat, { rimStrength: 0.3, shadowStrength: 0.4 });

  const cheeseMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.76
  });
  applyTwilightShader(cheeseMat, { rimStrength: 0.35, shadowStrength: 0.35 });

  const flourMat = new THREE.MeshStandardMaterial({
    color: '#d4cbba',
    roughness: 0.94
  });
  applyTwilightShader(flourMat, { rimStrength: 0.24, shadowStrength: 0.42 });

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: '#854d0e',
    roughness: 0.42,
    metalness: 0.1
  });
  applyTwilightShader(ceramicMat, { rimStrength: 0.4, shadowStrength: 0.35 });

  const wineBottleMat = new THREE.MeshStandardMaterial({
    color: '#153322',
    roughness: 0.22,
    metalness: 0.15
  });
  applyTwilightShader(wineBottleMat, { rimStrength: 0.55, shadowStrength: 0.3 });

  // =========================================================================
  // 2. Keep Entrance: Cellar Trapdoor & Stone Stairwell Lip
  // =========================================================================
  const trapdoorGroup = new THREE.Group();
  trapdoorGroup.name = 'keep_cellar_trapdoor';
  trapdoorGroup.position.set(KEEP_TRAPDOOR_POS.x, KEEP_TRAPDOOR_POS.y, KEEP_TRAPDOOR_POS.z);

  // Raised stone stairwell curb / frame
  const curbGeo = new THREE.BoxGeometry(1.8, 0.08, 1.8);
  const curb = markShadow(new THREE.Mesh(curbGeo, darkStoneMat));
  curb.position.y = 0.04;
  trapdoorGroup.add(curb);

  // Recessed wooden hatch doors (left & right halves)
  for (const side of [-1, 1] as const) {
    const door = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 1.5), timberMat));
    door.position.set(side * 0.37, 0.065, 0);
    trapdoorGroup.add(door);

    // Iron strap hinges
    for (const zOff of [-0.45, 0.45]) {
      const strap = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.015, 0.09), ironMat));
      strap.position.set(side * 0.37, 0.095, zOff);
      trapdoorGroup.add(strap);

      const hingeKnuckle = markShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 8), ironMat)
      );
      hingeKnuckle.rotation.x = Math.PI * 0.5;
      hingeKnuckle.position.set(side * 0.72, 0.095, zOff);
      trapdoorGroup.add(hingeKnuckle);
    }

    // Heavy iron pull-ring handle
    const ringPlate = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.08), ironMat));
    ringPlate.position.set(side * 0.16, 0.095, 0);
    const pullRing = markShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), ironMat)
    );
    pullRing.rotation.x = Math.PI * 0.5;
    pullRing.position.set(side * 0.16, 0.105, 0);
    trapdoorGroup.add(ringPlate, pullRing);
  }

  // Iron locking hasp plate at center
  const centerHasp = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.22), ironMat));
  centerHasp.position.set(0, 0.095, 0);
  trapdoorGroup.add(centerHasp);

  scene.add(trapdoorGroup);

  // Register Keep trapdoor collision & interaction
  worldCollision.addBox(-7.0, 3.5, 0.9, 0.9, 'prop', 0, 'cellar_trapdoor');
  registerInteractive(trapdoorGroup, {
    type: 'inspect',
    id: 'cellar_trapdoor',
    name: 'Cellar Trapdoor',
    examine:
      'A heavy iron-banded wooden trapdoor leading down into the cool Oakhaven Cellar.'
  });

  // =========================================================================
  // 3. Cellar Interior Walkable Floor
  // =========================================================================
  // Floor mesh spanning [491, 509] x [492, 508] at y = -18
  const floorGeo = new THREE.BoxGeometry(18.0, 0.3, 16.0);
  const floorMesh = markShadow(new THREE.Mesh(floorGeo, floorMat), false, true);
  floorMesh.name = 'cellar_floor_mesh';
  floorMesh.position.set(500.0, -18.15, 500.0);
  cellarGroup.add(floorMesh);

  // Register WalkableDeck in WorldCollision
  const cellarDeck: WalkableDeck & { tag?: string } = {
    id: 'cellar_floor',
    tag: 'cellar_floor',
    minX: 491.0,
    maxX: 509.0,
    minZ: 492.0,
    maxZ: 508.0,
    deckY: -18.0,
    entryZones: [{ minX: 491.0, maxX: 509.0, minZ: 492.0, maxZ: 508.0 }]
  };
  worldCollision.addWalkableDeck(cellarDeck);

  // Baseboard stone skirts around the floor perimeter
  const skirtNorth = markShadow(new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.22, 0.15), darkStoneMat));
  skirtNorth.position.set(500.0, -17.9, 492.08);
  const skirtSouth = markShadow(new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.22, 0.15), darkStoneMat));
  skirtSouth.position.set(500.0, -17.9, 507.92);
  const skirtWest = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 16.0), darkStoneMat));
  skirtWest.position.set(491.08, -17.9, 500.0);
  const skirtEast = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 16.0), darkStoneMat));
  skirtEast.position.set(508.92, -17.9, 500.0);
  cellarGroup.add(skirtNorth, skirtSouth, skirtWest, skirtEast);

  // =========================================================================
  // 4. Stone-Brick Walls & Buttress Framing
  // =========================================================================
  const wallHeight = 4.5;
  const wallCenterY = -18.0 + wallHeight * 0.5; // -15.75

  // North wall at z = 492 (inner), center at cz = 491.6, halfD = 0.4, halfW = 9.4
  const wallNorthGeo = new THREE.BoxGeometry(18.8, wallHeight, 0.8);
  const wallNorth = markShadow(new THREE.Mesh(wallNorthGeo, wallMat));
  wallNorth.position.set(500.0, wallCenterY, 491.6);
  cellarGroup.add(wallNorth);
  worldCollision.addBox(500.0, 491.6, 9.4, 0.4, 'wall', 0, 'cellar_wall_north');

  // South wall at z = 508 (inner), center at cz = 508.4, halfD = 0.4, halfW = 9.4
  const wallSouthGeo = new THREE.BoxGeometry(18.8, wallHeight, 0.8);
  const wallSouth = markShadow(new THREE.Mesh(wallSouthGeo, wallMat));
  wallSouth.position.set(500.0, wallCenterY, 508.4);
  cellarGroup.add(wallSouth);
  worldCollision.addBox(500.0, 508.4, 9.4, 0.4, 'wall', 0, 'cellar_wall_south');

  // West wall at x = 491 (inner), center at cx = 490.6, halfW = 0.4, halfD = 8.4
  const wallWestGeo = new THREE.BoxGeometry(0.8, wallHeight, 16.8);
  const wallWest = markShadow(new THREE.Mesh(wallWestGeo, wallMat));
  wallWest.position.set(490.6, wallCenterY, 500.0);
  cellarGroup.add(wallWest);
  worldCollision.addBox(490.6, 500.0, 0.4, 8.4, 'wall', 0, 'cellar_wall_west');

  // East wall at x = 509 (inner), center at cx = 509.4, halfW = 0.4, halfD = 8.4
  const wallEastGeo = new THREE.BoxGeometry(0.8, wallHeight, 16.8);
  const wallEast = markShadow(new THREE.Mesh(wallEastGeo, wallMat));
  wallEast.position.set(509.4, wallCenterY, 500.0);
  cellarGroup.add(wallEast);
  worldCollision.addBox(509.4, 500.0, 0.4, 8.4, 'wall', 0, 'cellar_wall_east');

  // Decorative buttresses / pilasters along the stone walls
  function addWallPilaster(x: number, z: number, rotY = 0) {
    const pilasterGrp = new THREE.Group();
    pilasterGrp.position.set(x, -18.0, z);
    pilasterGrp.rotation.y = rotY;

    // Plinth base
    const plinth = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.35), darkStoneMat));
    plinth.position.set(0, 0.225, 0);
    // Shaft
    const shaft = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6, 0.25), darkStoneMat));
    shaft.position.set(0, 2.25, -0.02);
    // Stepped upper corbel supporting ceiling beam
    const corbel = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.38), darkStoneMat));
    corbel.position.set(0, 4.25, 0.03);

    pilasterGrp.add(plinth, shaft, corbel);
    cellarGroup.add(pilasterGrp);
  }

  // Pilasters along North & South walls
  for (const px of [495.0, 500.0, 505.0]) {
    addWallPilaster(px, 492.12, 0);
    addWallPilaster(px, 507.88, Math.PI);
  }
  // Pilasters along West & East walls
  for (const pz of [496.0, 500.0, 504.0]) {
    addWallPilaster(491.12, pz, Math.PI * 0.5);
    addWallPilaster(508.88, pz, -Math.PI * 0.5);
  }

  // =========================================================================
  // 5. Timber Support Pillars & Ceiling Beams
  // =========================================================================
  const pillarPositions = [
    { x: 495.0, z: 496.0, id: 'cellar_pillar_nw' },
    { x: 505.0, z: 496.0, id: 'cellar_pillar_ne' },
    { x: 495.0, z: 504.0, id: 'cellar_pillar_sw' },
    { x: 505.0, z: 504.0, id: 'cellar_pillar_se' }
  ];

  for (const p of pillarPositions) {
    const pillarGrp = new THREE.Group();
    pillarGrp.position.set(p.x, -18.0, p.z);

    // Stone plinth base
    const pPlinth = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.72), darkStoneMat));
    pPlinth.position.set(0, 0.25, 0);
    pillarGrp.add(pPlinth);

    // Heavy square timber post
    const post = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.6, 0.52), timberMat));
    post.position.set(0, 2.3, 0);
    pillarGrp.add(post);

    // Iron reinforcement collars
    for (const cy of [1.2, 3.2]) {
      const collar = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), ironMat));
      collar.position.set(0, cy, 0);
      pillarGrp.add(collar);
    }

    // Carved capital block
    const cap = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.4, 0.74), timberMat));
    cap.position.set(0, 4.3, 0);
    pillarGrp.add(cap);

    // 4 diagonal knee braces spreading to support ceiling beams
    for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
      const brace = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.18), timberMat));
      brace.rotation.z = 0.65;
      brace.rotation.y = ang;
      brace.position.set(Math.cos(ang) * 0.34, 3.82, Math.sin(ang) * 0.34);
      pillarGrp.add(brace);
    }

    cellarGroup.add(pillarGrp);
    worldCollision.addBox(p.x, p.z, 0.4, 0.4, 'pillar', 0, p.id);
  }

  // Cross-timber ceiling beams & rafters grouped so they can be culled cleanly from above.
  // Each beam omits its +Y top face and uses FrontSide material so underside/side faces
  // render normally from inside the cellar while disappearing from above.
  const ceilingRaftersGroup = new THREE.Group();
  ceilingRaftersGroup.name = 'cellar_ceiling_rafters';

  // Longitudinal main beams along X = 495, 500, 505 from z = 492 to 508
  for (const bx of [495.0, 500.0, 505.0]) {
    const beam = markShadow(new THREE.Mesh(createOpenTopBeamGeometry(0.44, 0.42, 16.0), rafterMat));
    beam.position.set(bx, -13.72, 500.0);
    ceilingRaftersGroup.add(beam);
  }

  // Transverse cross-beams along Z = 496, 500, 504 from x = 491 to 509
  for (const bz of [496.0, 500.0, 504.0]) {
    const beam = markShadow(new THREE.Mesh(createOpenTopBeamGeometry(18.0, 0.38, 0.44), rafterMat));
    beam.position.set(500.0, -13.74, bz);
    ceilingRaftersGroup.add(beam);
  }

  // Secondary ceiling rafters running along Z
  for (let rx = 492.5; rx <= 507.5; rx += 1.5) {
    if (Math.abs(rx - 495) < 0.4 || Math.abs(rx - 500) < 0.4 || Math.abs(rx - 505) < 0.4) {
      continue;
    }
    const rafter = markShadow(
      new THREE.Mesh(createOpenTopBeamGeometry(0.18, 0.22, 16.0), rafterMat)
    );
    rafter.position.set(rx, -13.6, 500.0);
    ceilingRaftersGroup.add(rafter);
  }
  cellarGroup.add(ceilingRaftersGroup);

  // Ceiling mesh at y = -13.5 with THREE.FrontSide normals facing downward
  // When viewed from above (y > -13.5), backface culling keeps the cellar open to camera.
  const ceilingGeo = new THREE.PlaneGeometry(18.0, 16.0);
  const ceilingMesh = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceilingMesh.position.set(500.0, -13.5, 500.0);
  ceilingMesh.rotation.x = Math.PI * 0.5; // Rotates +Z normal to point straight down (-Y)
  ceilingMesh.receiveShadow = false;
  cellarGroup.add(ceilingMesh);

  // =========================================================================
  // 6. Warm Flickering Wall Sconces
  // =========================================================================
  const sconceConfigs = [
    { x: 500.0, y: -15.8, z: 492.25, rotY: 0 },
    { x: 500.0, y: -15.8, z: 507.75, rotY: Math.PI },
    { x: 491.25, y: -15.8, z: 497.2, rotY: Math.PI * 0.5 },
    { x: 508.75, y: -15.8, z: 497.8, rotY: -Math.PI * 0.5 },
    { x: 495.42, y: -15.8, z: 496.0, rotY: Math.PI * 0.5 },
    { x: 504.58, y: -15.8, z: 504.0, rotY: -Math.PI * 0.5 }
  ];

  for (let i = 0; i < sconceConfigs.length; i++) {
    const sc = sconceConfigs[i];
    const sGroup = new THREE.Group();
    sGroup.name = `cellar_sconce_${i + 1}`;
    sGroup.position.set(sc.x, sc.y, sc.z);
    sGroup.rotation.y = sc.rotY;

    // Iron wall plate
    const wallPlate = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.04), ironMat));
    sGroup.add(wallPlate);

    // Curved iron bracket arm extending out
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.1, 0.02),
      new THREE.Vector3(0, -0.06, 0.16),
      new THREE.Vector3(0, 0.08, 0.28),
      new THREE.Vector3(0, 0.14, 0.26)
    ]);
    const bracketArm = markShadow(
      new THREE.Mesh(new THREE.TubeGeometry(armCurve, 8, 0.018, 6, false), ironMat)
    );
    sGroup.add(bracketArm);

    // Iron cresset cup / torch bowl
    const cup = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.12, 8), ironMat)
    );
    cup.position.set(0, 0.18, 0.26);
    sGroup.add(cup);

    // Glowing flame ember core
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), emberMat);
    ember.position.set(0, 0.24, 0.26);
    sGroup.add(ember);

    // Faceted animated flame mesh
    const flameGeo = new THREE.OctahedronGeometry(0.11, 0);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.scale.set(0.75, 1.45, 0.75);
    flameMesh.position.set(0, 0.3, 0.26);
    sGroup.add(flameMesh);

    // Warm point light (#ff9b3d, intensity ~2.5, distance ~12)
    const baseIntensity = 2.5;
    const light = new THREE.PointLight('#ff9b3d', baseIntensity, 12.0);
    light.position.set(0, 0.32, 0.26);
    sGroup.add(light);

    cellarGroup.add(sGroup);

    sconces.push({
      group: sGroup,
      light,
      flameMesh,
      baseIntensity,
      phase: i * 1.35 + 0.4
    });
  }

  // =========================================================================
  // 7. Wooden Storage Shelves & Sculpted Provisions
  // =========================================================================
  const shelfGroup = new THREE.Group();
  shelfGroup.name = 'cellar_provision_shelves';
  shelfGroup.position.set(491.9, -18.0, 500.5);

  // 4 vertical timber uprights
  for (const ox of [-0.28, 0.28]) {
    for (const oz of [-1.3, 1.3]) {
      const post = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.8, 0.09), timberMat));
      post.position.set(ox, 1.4, oz);
      shelfGroup.add(post);
    }
  }

  // 3 horizontal plank shelves
  const shelfHeights = [0.45, 1.35, 2.25];
  for (const sy of shelfHeights) {
    const plank = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 2.85), timberMat));
    plank.position.set(0, sy, 0);
    shelfGroup.add(plank);
  }

  // Back cross-braces
  for (const side of [-1, 1] as const) {
    const brace = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.4, 0.04), timberMat));
    brace.rotation.x = side * 0.45;
    brace.position.set(-0.32, 1.35, side * 0.45);
    shelfGroup.add(brace);
  }

  // Shelf 1 (Bottom, y = 0.45): Flour sacks & ceramic jugs
  for (let zIdx = -0.9; zIdx <= -0.3; zIdx += 0.35) {
    const sackGrp = new THREE.Group();
    sackGrp.position.set(-0.04, 0.48, zIdx);

    const sackBody = markShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), flourMat)
    );
    sackBody.scale.set(1.05, 1.25, 0.88);
    sackBody.position.y = 0.2;

    const sackTie = markShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 10), timberMat)
    );
    sackTie.rotation.x = Math.PI * 0.5;
    sackTie.position.y = 0.41;

    const sackFlap = markShadow(
      new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.1, 8), flourMat)
    );
    sackFlap.position.y = 0.47;

    sackGrp.add(sackBody, sackTie, sackFlap);
    shelfGroup.add(sackGrp);
  }

  // Ceramic jugs on bottom shelf
  for (let zIdx = 0.3; zIdx <= 0.9; zIdx += 0.32) {
    const jugGrp = new THREE.Group();
    jugGrp.position.set(0.02, 0.48, zIdx);

    const jugBody = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.28, 10), ceramicMat)
    );
    jugBody.position.y = 0.14;

    const jugNeck = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 8), ceramicMat)
    );
    jugNeck.position.y = 0.32;

    const handle = markShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 10), ceramicMat)
    );
    handle.position.set(0.11, 0.22, 0);

    jugGrp.add(jugBody, jugNeck, handle);
    shelfGroup.add(jugGrp);
  }

  // Shelf 2 (Middle, y = 1.35): Cheese wheels
  for (let zIdx = -1.0; zIdx <= 1.0; zIdx += 0.45) {
    const cheeseWheel = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14), cheeseMat)
    );
    cheeseWheel.position.set(0.0, 1.35 + 0.06, zIdx);
    shelfGroup.add(cheeseWheel);

    // Stack a smaller wheel on alternating cheese
    if (Math.abs(zIdx) < 0.6) {
      const topWheel = markShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), cheeseMat)
      );
      topWheel.position.set(0.02, 1.35 + 0.17, zIdx);
      shelfGroup.add(topWheel);
    }
  }

  // Shelf 3 (Top, y = 2.25): Golden-brown bread loaves & glass jars
  for (let zIdx = -1.0; zIdx <= 0.2; zIdx += 0.36) {
    const loaf = markShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), breadMat)
    );
    loaf.scale.set(1.3, 0.65, 0.82);
    loaf.position.set(0.0, 2.25 + 0.08, zIdx);
    shelfGroup.add(loaf);
  }

  for (let zIdx = 0.5; zIdx <= 1.0; zIdx += 0.28) {
    const jar = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.18, 10), wineBottleMat)
    );
    jar.position.set(0.0, 2.25 + 0.09, zIdx);

    const lid = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10), timberMat)
    );
    lid.position.set(0.0, 2.25 + 0.19, zIdx);
    shelfGroup.add(jar, lid);
  }

  cellarGroup.add(shelfGroup);

  // Register Shelf collision & interaction
  worldCollision.addBox(491.9, 500.5, 0.5, 1.5, 'prop', 0, 'cellar_provision_shelf');
  registerInteractive(shelfGroup, {
    type: 'inspect',
    id: 'cellar_provision_shelf',
    name: 'Provision Shelf',
    examine:
      'Sturdy wooden shelves stacked with flour sacks, wheels of cheese, and bread loaves.'
  });

  // =========================================================================
  // 8. Tall Wooden Wine Rack with Lattice Cubby Frame & Bottles
  // =========================================================================
  const wineRackGroup = new THREE.Group();
  wineRackGroup.name = 'cellar_wine_rack';
  wineRackGroup.position.set(508.1, -18.0, 501.5);

  // Outer framing box
  const rackFrameMat = timberMat;
  const rackWidth = 0.65;
  const rackHeight = 3.2;
  const rackLength = 2.8;

  // Vertical sides & dividers
  for (const z of [-1.35, -0.68, 0.0, 0.68, 1.35]) {
    const vPlank = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth, rackHeight, 0.05), rackFrameMat));
    vPlank.position.set(0, rackHeight * 0.5, z);
    wineRackGroup.add(vPlank);
  }

  // Horizontal shelf tiers (5 tiers)
  const tierHeights = [0.3, 0.95, 1.6, 2.25, 2.9];
  for (const ty of tierHeights) {
    const hPlank = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth, 0.045, rackLength), rackFrameMat));
    hPlank.position.set(0, ty, 0);
    wineRackGroup.add(hPlank);
  }

  // Top cap & base plinth
  const rackTop = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth + 0.08, 0.08, rackLength + 0.12), rackFrameMat));
  rackTop.position.set(0, rackHeight, 0);
  const rackBase = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth + 0.08, 0.1, rackLength + 0.12), darkStoneMat));
  rackBase.position.set(0, 0.05, 0);
  wineRackGroup.add(rackTop, rackBase);

  // Diagonal lattice cross-slats in each cubby section
  const colCenters = [-1.015, -0.34, 0.34, 1.015];
  for (let c = 0; c < colCenters.length; c++) {
    const cx = colCenters[c];
    for (let r = 0; r < 4; r++) {
      const cy = (tierHeights[r] + tierHeights[r + 1]) * 0.5;

      const slat1 = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth - 0.06, 0.02, 0.72), timberMat));
      slat1.rotation.x = 0.52;
      slat1.position.set(0, cy, cx);

      const slat2 = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rackWidth - 0.06, 0.02, 0.72), timberMat));
      slat2.rotation.x = -0.52;
      slat2.position.set(0, cy, cx);

      wineRackGroup.add(slat1, slat2);

      // Sparsely populate bottles lying horizontally
      const hasLeftBottle = (c * 3 + r * 5) % 2 === 0;
      const hasRightBottle = (c * 7 + r * 2) % 3 === 0;

      if (hasLeftBottle) {
        const bottle = markShadow(
          new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.34, 10), wineBottleMat)
        );
        bottle.rotation.z = Math.PI * 0.5;
        bottle.position.set(0, cy - 0.1, cx - 0.12);

        const neck = markShadow(
          new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.038, 0.14, 8), wineBottleMat)
        );
        neck.rotation.z = Math.PI * 0.5;
        neck.position.set(-0.22, cy - 0.1, cx - 0.12);

        const cork = markShadow(
          new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 6), timberMat)
        );
        cork.rotation.z = Math.PI * 0.5;
        cork.position.set(-0.3, cy - 0.1, cx - 0.12);

        wineRackGroup.add(bottle, neck, cork);
      }

      if (hasRightBottle) {
        const bottle = markShadow(
          new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.34, 10), wineBottleMat)
        );
        bottle.rotation.z = Math.PI * 0.5;
        bottle.position.set(0, cy + 0.1, cx + 0.12);

        const neck = markShadow(
          new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.038, 0.14, 8), wineBottleMat)
        );
        neck.rotation.z = Math.PI * 0.5;
        neck.position.set(-0.22, cy + 0.1, cx + 0.12);

        wineRackGroup.add(bottle, neck);
      }
    }
  }

  cellarGroup.add(wineRackGroup);

  // Register Wine Rack collision & interaction
  worldCollision.addBox(508.1, 501.5, 0.5, 1.5, 'prop', 0, 'cellar_wine_rack');
  registerInteractive(wineRackGroup, {
    type: 'inspect',
    id: 'cellar_wine_rack',
    name: 'Wine Rack',
    examine:
      'A tall cellar rack holding dusty vintage wine bottles in wooden cubbies.'
  });

  // =========================================================================
  // 9. Barrels & Crate Clutter
  // =========================================================================
  // South-West corner cluster around (492.8, 506.2)
  const swClutterGrp = new THREE.Group();
  swClutterGrp.position.set(492.8, -18.0, 506.2);

  const b1 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 1.05 });
  b1.position.set(-0.35, 0, 0.25);
  const b2 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 0.95 });
  b2.position.set(0.35, 0, -0.25);
  const cr1 = createIronBandedCrate({ woodMat: timberMat, ironMat, scale: 1.0 });
  cr1.position.set(-0.25, 0, -0.4);
  const cr2 = createIronBandedCrate({ woodMat: timberMat, ironMat, scale: 0.85 });
  cr2.position.set(-0.22, 0.68, -0.38);
  cr2.rotation.y = 0.25;
  swClutterGrp.add(b1, b2, cr1, cr2);
  cellarGroup.add(swClutterGrp);
  worldCollision.addBox(492.8, 506.2, 1.0, 1.0, 'prop', 0, 'cellar_clutter_sw');

  // South-East corner cluster around (507.2, 506.2)
  const seClutterGrp = new THREE.Group();
  seClutterGrp.position.set(507.2, -18.0, 506.2);

  const b3 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 1.1 });
  b3.position.set(0.3, 0, 0.3);
  const b4 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 1.0 });
  b4.position.set(-0.35, 0, 0.25);
  const crStack = createIronBandedCrateStack(timberMat, ironMat, 2);
  crStack.scale.setScalar(0.95);
  crStack.position.set(0.1, 0, -0.3);
  seClutterGrp.add(b3, b4, crStack);
  cellarGroup.add(seClutterGrp);
  worldCollision.addBox(507.2, 506.2, 1.0, 1.0, 'prop', 0, 'cellar_clutter_se');

  // North-West corner clutter near (492.6, 493.5)
  const nwClutterGrp = new THREE.Group();
  nwClutterGrp.position.set(492.6, -18.0, 493.5);
  const b5 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 1.05 });
  b5.position.set(-0.2, 0, -0.15);
  const cr3 = createIronBandedCrate({ woodMat: timberMat, ironMat, scale: 0.92 });
  cr3.position.set(0.25, 0, 0.2);
  nwClutterGrp.add(b5, cr3);
  cellarGroup.add(nwClutterGrp);
  worldCollision.addBox(492.6, 493.5, 0.75, 0.75, 'prop', 0, 'cellar_clutter_nw');

  // North-East corner clutter near (507.4, 493.5)
  const neClutterGrp = new THREE.Group();
  neClutterGrp.position.set(507.4, -18.0, 493.5);
  const b6 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 0.98 });
  b6.position.set(0.2, 0, -0.15);
  const b7 = createIronBandedBarrel({ woodMat: timberMat, ironMat, scale: 0.9 });
  b7.position.set(-0.25, 0, 0.2);
  neClutterGrp.add(b6, b7);
  cellarGroup.add(neClutterGrp);
  worldCollision.addBox(507.4, 493.5, 0.75, 0.75, 'prop', 0, 'cellar_clutter_ne');

  // =========================================================================
  // 10. Cellar Exit Ladder
  // =========================================================================
  const ladderGroup = new THREE.Group();
  ladderGroup.name = 'cellar_exit_ladder';
  ladderGroup.position.set(CELLAR_LADDER_POS.x, CELLAR_LADDER_POS.y, CELLAR_LADDER_POS.z);

  // Leaning ladder angled from z = 493.2 (floor) to z = 492.2 (wall top at y = -13.5)
  // Height = 4.5, Z delta = -1.0 -> pitch angle = atan2(-1.0, 4.5) ~ -0.218 rad
  const ladderPitch = -0.218;
  const ladderLength = Math.hypot(4.5, 1.0); // ~4.61

  const ladderSubGrp = new THREE.Group();
  ladderSubGrp.rotation.x = ladderPitch;

  // Sturdy golden-oak side rails
  for (const side of [-1, 1] as const) {
    const rail = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.085, ladderLength, 0.14), ladderWoodMat)
    );
    rail.position.set(side * 0.32, ladderLength * 0.5, 0);
    ladderSubGrp.add(rail);

    // Iron wall-mount bracket at top
    const wallBracket = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.24), ironMat)
    );
    wallBracket.position.set(side * 0.32, ladderLength - 0.1, -0.06);
    ladderSubGrp.add(wallBracket);
  }

  // 13 cylindrical golden-oak rungs
  const rungCount = 13;
  for (let r = 1; r <= rungCount; r++) {
    const ry = (r / (rungCount + 1)) * ladderLength;
    const rung = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), ladderWoodMat)
    );
    rung.rotation.z = Math.PI * 0.5;
    rung.position.set(0, ry, 0);
    ladderSubGrp.add(rung);
  }

  // Invisible raycast hit-box spanning ladder width and height for reliable clicks/taps
  const ladderHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, ladderLength, 0.75),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false
    })
  );
  ladderHitbox.name = 'cellar_ladder_hitbox';
  ladderHitbox.position.set(0, ladderLength * 0.5, 0);
  ladderHitbox.castShadow = false;
  ladderHitbox.receiveShadow = false;
  ladderHitbox.visible = true;
  ladderSubGrp.add(ladderHitbox);

  ladderGroup.add(ladderSubGrp);

  // Recessed wooden stairwell trapdoor frame / light-shaft rim overhead at ceiling
  const trapdoorRimGrp = new THREE.Group();
  trapdoorRimGrp.name = 'cellar_ladder_trapdoor_rim';
  trapdoorRimGrp.position.set(0, 4.46, -0.9);

  const rimGlowMat = new THREE.MeshBasicMaterial({
    color: '#ffcc70',
    side: THREE.FrontSide
  });

  // 4-sided wooden frame hugging the ceiling opening above the ladder
  const rimFront = markShadow(new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.09, 0.1), ladderWoodMat));
  rimFront.position.set(0, -0.02, 0.28);
  const rimBack = markShadow(new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.09, 0.1), ladderWoodMat));
  rimBack.position.set(0, -0.02, -0.26);
  const rimLeft = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.64), ladderWoodMat));
  rimLeft.position.set(-0.63, -0.02, 0.01);
  const rimRight = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.64), ladderWoodMat));
  rimRight.position.set(0.63, -0.02, 0.01);

  // Warm amber emissive glow strip recessed inside the trapdoor lip (facing downward)
  const glowStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.44), rimGlowMat);
  glowStrip.rotation.x = Math.PI * 0.5;
  glowStrip.position.set(0, 0.01, 0.01);
  glowStrip.castShadow = false;
  glowStrip.receiveShadow = false;

  trapdoorRimGrp.add(rimFront, rimBack, rimLeft, rimRight, glowStrip);
  ladderGroup.add(trapdoorRimGrp);

  // Dedicated warm iron-and-amber lantern mounted beside the ladder (excluded from sconces[])
  const lanternGrp = new THREE.Group();
  lanternGrp.name = 'cellar_ladder_lantern';
  lanternGrp.position.set(0.48, 2.25, -0.35);

  const lanternBracket = markShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), ironMat)
  );
  lanternBracket.position.set(-0.1, 0.16, -0.06);

  const lanternCap = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.11, 0.08, 6), ironMat)
  );
  lanternCap.position.set(0, 0.13, 0);

  const lanternBase = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.05, 6), ironMat)
  );
  lanternBase.position.set(0, -0.11, 0);

  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffd27d',
    emissive: '#ff9e2c',
    emissiveIntensity: 1.65,
    roughness: 0.28,
    metalness: 0.05
  });
  const lanternCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.19, 8),
    lanternGlassMat
  );
  lanternCore.position.set(0, 0.01, 0);
  lanternCore.castShadow = false;
  lanternCore.receiveShadow = false;

  const ladderLight = new THREE.PointLight('#ffb84d', 3.1, 9.0);
  ladderLight.position.set(0, 0.02, 0.04);

  lanternGrp.add(lanternBracket, lanternCap, lanternBase, lanternCore, ladderLight);
  ladderGroup.add(lanternGrp);

  cellarGroup.add(ladderGroup);

  // Register Ladder collision from north wall (492.0) to the ladder base (493.2) so no
  // pocket exists behind the ladder while keeping CELLAR_SPAWN_POS (500.0, 494.0) walkable.
  // Box max Z (493.2) stays clear of the spawn cell (494.25 - 493.2 = 1.05 > 0.65 clearance,
  // and 494 - 493.2 = 0.8 > actor radius 0.36) so tap-to-move never stalls against the ladder.
  worldCollision.addBox(500.0, 492.6, 0.55, 0.6, 'prop', 0, 'cellar_ladder');
  registerInteractive(ladderGroup, {
    type: 'inspect',
    id: 'cellar_ladder',
    name: 'Cellar Ladder',
    examine: 'A sturdy wooden exit ladder leading back up to Oakhaven Keep.'
  });

  // Attach root cellar group to scene
  scene.add(cellarGroup);

  // =========================================================================
  // 11. Cellar NavGrid
  // =========================================================================
  const cellarNavGrid = new NavGrid({
    minX: 490.0,
    maxX: 510.0,
    minZ: 491.0,
    maxZ: 509.0,
    cellSize: 0.5,
    worldCollision
  });
  cellarNavGrid.bake();

  // =========================================================================
  // 12. Giant Rats
  // =========================================================================
  const ratDef: EnemyDef = getEnemyDef('field_rat') ?? {
    id: 'field_rat',
    name: 'Field Rat',
    combatLevel: 2,
    maxHp: 5,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 2, strength: 2, defence: 2, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 0,
      rangedDefence: 0,
      magicDefence: 0
    },
    loot: [
      { itemId: 'coins', minQty: 3, maxQty: 12, chance: 0.9 },
      { itemId: 'raw_shrimp', minQty: 1, maxQty: 1, chance: 0.45 }
    ],
    location: 'Oakhaven Cellar',
    color: '#7a6855'
  };

  const ratSpawns = [
    { x: 496.0, y: -18.0, z: 498.0, yaw: 0.8 },
    { x: 504.0, y: -18.0, z: 499.0, yaw: -1.2 },
    { x: 497.0, y: -18.0, z: 504.0, yaw: 2.1 },
    { x: 503.0, y: -18.0, z: 503.0, yaw: -2.4 }
  ];

  for (let i = 0; i < ratSpawns.length; i++) {
    const sp = ratSpawns[i];
    const spawnId = `cellar_rat_${i + 1}`;
    const rig = monsterFactory('field_rat', ratDef, textures);
    rig.root.position.set(sp.x, sp.y, sp.z);
    rig.root.rotation.y = sp.yaw;
    scene.add(rig.root);

    registerInteractive(rig.root, {
      type: 'combat',
      id: 'field_rat',
      spawnId,
      name: 'Giant Rat (Lv-2)'
    });

    rats.push({
      rig,
      spawnId,
      homeX: sp.x,
      homeZ: sp.z,
      curX: sp.x,
      curZ: sp.z,
      facingYaw: sp.yaw,
      movePhase: Math.random() * Math.PI * 2,
      isMoving: false,
      navPath: null,
      navPathIdx: 0,
      wanderCooldown: 1.5 + Math.random() * 3.0,
      speed: 1.25 + Math.random() * 0.35,
      wanderRadius: 3.2
    });
  }

  // =========================================================================
  // 13. Update Function
  // =========================================================================
  function update(dt: number, animTime: number, _playerPos?: THREE.Vector3): void {
    // 1. Sconce torch flicker & flame pulse
    for (let i = 0; i < sconces.length; i++) {
      const sc = sconces[i];
      const flicker =
        Math.sin(animTime * 9.2 + sc.phase) * 0.28 +
        Math.cos(animTime * 18.5 + sc.phase * 2.2) * 0.16 +
        Math.sin(animTime * 31.0 + sc.phase * 3.7) * 0.08;

      sc.light.intensity = Math.max(1.6, Math.min(3.8, sc.baseIntensity + flicker));

      const flameScale = 1.0 + flicker * 0.18;
      sc.flameMesh.scale.set(0.75 * flameScale, 1.45 * (1.0 + flicker * 0.3), 0.75 * flameScale);
    }

    // 2. Giant Rats wander AI leashed to cellar bounds
    for (let i = 0; i < rats.length; i++) {
      const rat = rats[i];

      if (!rat.isMoving) {
        rat.wanderCooldown -= dt;
        if (rat.wanderCooldown <= 0) {
          rat.wanderCooldown = 2.5 + Math.random() * 3.5;
          const target = pickWanderTarget(
            cellarNavGrid,
            rat.homeX,
            rat.homeZ,
            rat.wanderRadius,
            rat.facingYaw
          );
          if (target) {
            const clampedX = Math.max(RAT_MIN_X, Math.min(RAT_MAX_X, target.x));
            const clampedZ = Math.max(RAT_MIN_Z, Math.min(RAT_MAX_Z, target.z));
            if (cellarNavGrid.isWalkable(clampedX, clampedZ)) {
              const path = cellarNavGrid.findPath(rat.curX, rat.curZ, clampedX, clampedZ);
              if (path && path.length > 0) {
                rat.navPath = path;
                rat.navPathIdx = 0;
                rat.isMoving = true;
              }
            }
          }
        }
      }

      if (rat.isMoving && rat.navPath) {
        if (rat.navPathIdx >= rat.navPath.length) {
          rat.isMoving = false;
          rat.navPath = null;
        } else {
          const wp = rat.navPath[rat.navPathIdx];
          const dx = wp.x - rat.curX;
          const dz = wp.z - rat.curZ;
          const dist = Math.hypot(dx, dz);

          if (dist <= 0.15) {
            rat.curX = wp.x;
            rat.curZ = wp.z;
            rat.navPathIdx++;
            if (rat.navPathIdx >= rat.navPath.length) {
              rat.isMoving = false;
              rat.navPath = null;
            }
          } else {
            const step = Math.min(dist, rat.speed * dt);
            const targetX = rat.curX + (dx / dist) * step;
            const targetZ = rat.curZ + (dz / dist) * step;

            const res = worldCollision.resolveMovement(rat.curX, rat.curZ, targetX, targetZ, 0.32);
            rat.curX = Math.max(RAT_MIN_X, Math.min(RAT_MAX_X, res.x));
            rat.curZ = Math.max(RAT_MIN_Z, Math.min(RAT_MAX_Z, res.z));

            const targetYaw = Math.atan2(dx, dz);
            rat.facingYaw = rotateYawToward(rat.facingYaw, targetYaw, 6.0 * dt);
            rat.movePhase += dt * (rat.speed * 7.5);
          }
        }
      }

      rat.rig.root.position.set(rat.curX, -18.0, rat.curZ);
      rat.rig.root.rotation.y = rat.facingYaw;

      animateSculptedMonster(rat.rig, {
        time: animTime,
        isMoving: rat.isMoving,
        movePhase: rat.movePhase,
        attackPulse: 0,
        isDead: false
      });
    }
  }

  // =========================================================================
  // 14. Disposal / Cleanup
  // =========================================================================
  function dispose(): void {
    // Remove and dispose cellar interior meshes
    scene.remove(cellarGroup);
    disposeObject3D(cellarGroup, true);

    // Remove and dispose Keep trapdoor
    scene.remove(trapdoorGroup);
    disposeObject3D(trapdoorGroup, true);

    // Remove and dispose giant rats
    for (const rat of rats) {
      scene.remove(rat.rig.root);
      disposeObject3D(rat.rig.root, true);
    }
    rats.length = 0;
    sconces.length = 0;
  }

  return {
    group: cellarGroup,
    trapdoorGroup,
    cellarNavGrid,
    rats,
    sconces,
    update,
    dispose
  };
}
