import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';

/**
 * Context handed to the Dawnport expansion builder by SceneShell.
 * Keeps the module independent of SceneShell internals: SceneShell stays lean,
 * all district geometry and collision registration lives here.
 */
export interface DawnportExpansionContext {
  scene: THREE.Scene;
  worldCollision: WorldCollisionSystem;
  textures: ProceduralTextureLibrary;
  castShadowMesh: (mesh: THREE.Mesh, receive?: boolean) => THREE.Mesh;
  registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => void;
  addGlowHalo: (pos: THREE.Vector3, colorHex: string, baseScale?: number, phase?: number) => void;
  getTerrainHeight: (x: number, z: number) => number;
  materials: DawnportMaterials;
  /** Level town-terrace height (y) at Dawnport center. */
  townY: number;
}

export interface DawnportMaterials {
  stone: THREE.Material;
  darkStone: THREE.Material;
  timber: THREE.Material;
  plaster: THREE.Material;
  roof: THREE.Material;
  deckWood: THREE.Material;
  railWood: THREE.Material;
  darkMetal: THREE.Material;
  lanternGlow: THREE.Material;
}

/** Expanded Dawnport land/water boundary (kept in sync with SceneShell terrain + water shaders). */
export const DAWNPORT_LAND_MAX_X = 130.0;
export const DAWNPORT_WATER_MIN_X = 130.5;
export const DAWNPORT_TOWN_MIN_X = 72.0;
export const DAWNPORT_TOWN_MAX_Z = 40.0;
export const DAWNPORT_TOWN_MIN_Z = -30.0;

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
  const { scene, castShadowMesh, materials, addGlowHalo, townY } = ctx;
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
  ctx.worldCollision.addCircle(x, z, 0.3, 'prop', `dawnport_lantern_${x}_${z}`);
}

function marketStall(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  canopyColor: string,
  id: string
): void {
  const { scene, castShadowMesh, worldCollision, townY } = ctx;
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
  worldCollision.addBox(x, z, 1.5, 0.85, 'prop', 0, id);
}

function crateStack(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  count = 2,
  id?: string
): void {
  const { scene, castShadowMesh, worldCollision, townY } = ctx;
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
  const { scene, castShadowMesh, worldCollision, townY } = ctx;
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
  if (id) {
    worldCollision.addBox(x, z, 0.42, 0.42, 'prop', 0, id);
  }
}

export function buildDawnportExpansion(ctx: DawnportExpansionContext): void {
  const {
    scene,
    worldCollision,
    castShadowMesh,
    townY,
    materials: { stone, darkStone, timber, plaster, roof, deckWood, railWood, darkMetal }
  } = ctx;

  const dawnStreet = streetMat(ctx.textures);

  // ------------------------------------------------------------------
  // Cobblestone streets & district paving (ground overlays, no collision)
  // ------------------------------------------------------------------
  const crossAvenue = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(52.0, 0.06, 5.0), dawnStreet));
  crossAvenue.position.set(96.0, townY + 0.02, 6.0);
  crossAvenue.receiveShadow = true;

  const smithingYard = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.05, 18.0), dawnStreet));
  smithingYard.position.set(102.0, townY + 0.02, -10.0);
  smithingYard.receiveShadow = true;

  const terraceWalk = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.06, 12.0), dawnStreet));
  terraceWalk.position.set(102.0, townY + 0.02, -22.0);
  terraceWalk.receiveShadow = true;

  const quayApron = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.06, 14.0), dawnStreet));
  quayApron.position.set(127.0, townY + 0.02, 6.0);
  quayApron.receiveShadow = true;

  scene.add(crossAvenue, smithingYard, terraceWalk, quayApron);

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
  // B. Shipyard & Docks — East Quay (walkable pier over the harbor sea)
  // ------------------------------------------------------------------
  const pierPlanks = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.22, 12.0), deckWood));
  pierPlanks.position.set(130.0, PIER_DECK_Y - 0.11, 6.0);
  scene.add(pierPlanks);

  // Support pilings over the water (x >= 130.5); quay apron (x < 130.5) is dry land
  for (const px of [131.0, 134.5]) {
    for (const pz of [0.35, 11.65]) {
      const piling = castShadowMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.8, 7), railWood)
      );
      piling.position.set(px, PIER_DECK_Y - 0.9, pz);
      scene.add(piling);
    }
  }

  const pierRail = (side: number) => {
    const rz = side < 0 ? 0.12 : 11.88;
    const rail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.12, 0.15), railWood));
    rail.position.set(130.0, PIER_DECK_Y + 0.82, rz);
    const midRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.08, 0.12), railWood));
    midRail.position.set(130.0, PIER_DECK_Y + 0.44, rz);
    scene.add(rail, midRail);
    for (let px = 124.25; px <= 135.75; px += 2.2) {
      const post = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.94, 0.15), railWood));
      post.position.set(px, PIER_DECK_Y + 0.42, rz);
      scene.add(post);
    }
    worldCollision.addBox(130.0, rz, 6.0, 0.18, 'dock_rail', 0, `dawnport_exp_pier_rail_${side < 0 ? 'n' : 's'}`);
  };
  pierRail(-1);
  pierRail(1);

  const tipRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 12.0), railWood));
  tipRail.position.set(135.88, PIER_DECK_Y + 0.82, 6.0);
  const tipMidRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 12.0), railWood));
  tipMidRail.position.set(135.88, PIER_DECK_Y + 0.44, 6.0);
  scene.add(tipRail, tipMidRail);
  for (let pz = 0.2; pz <= 11.8; pz += 1.9) {
    const tPost = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.94, 0.15), railWood));
    tPost.position.set(135.88, PIER_DECK_Y + 0.42, pz);
    scene.add(tPost);
  }
  worldCollision.addBox(135.88, 6.0, 0.18, 6.0, 'dock_rail', 0, 'dawnport_exp_pier_tip_rail');

  worldCollision.addWalkableDeck({
    id: 'dawnport_east_quay',
    minX: 124.0,
    maxX: 136.0,
    minZ: 0.0,
    maxZ: 12.0,
    deckY: PIER_DECK_Y,
    entryZones: [{ minX: 122.5, maxX: 128.0, minZ: 0.5, maxZ: 11.5 }]
  });

  // Shipyard master's office on the pier (timber-and-stone, two stories)
  const office = new THREE.Group();
  office.position.set(130.0, PIER_DECK_Y, 6.0);
  const officeBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 5.0), stone));
  officeBase.position.y = 0.45;
  const officeWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.4, 4.6), plaster));
  officeWalls.position.y = 2.6;
  const officeRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 5.2), roof));
  // Walls top at y = 2.6 + 3.4/2 = 4.3; seat roof flush: 4.3 + 0.3/2
  officeRoof.position.y = 4.45;
  const officeDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.16), darkMetal));
  officeDoor.position.set(0, 1.55, 2.28);
  office.add(officeBase, officeWalls, officeRoof, officeDoor);
  scene.add(office);
  addBuildingCol(worldCollision, 130.0, 6.0, 3.4, 2.7, 'dawnport_exp_shipyard_office');

  // Moored merchant ships in the harbor gaps between the piers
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
  addMooredShip(138.0, -4.0, 'dawnport_exp_ship_a'); // moored in the harbor gap, beyond the north finger dock
  addMooredShip(138.0, 16.0, 'dawnport_exp_ship_b'); // moored in the harbor gap, beyond the south finger dock

  // Cargo on the quay
  crateStack(ctx, 126.0, 4.0, 3, 'dawnport_exp_crates_quay_a');
  crateStack(ctx, 133.0, 8.5, 2, 'dawnport_exp_crates_quay_b');
  barrel(ctx, 128.5, 10.5, 'dawnport_exp_barrel_quay_a');
  barrel(ctx, 131.0, 3.0, 'dawnport_exp_barrel_quay_b');

  // Quay lanterns & light
  for (const [qx, qz, phase] of [[125.0, 3.0, 4.0], [134.0, 3.0, 5.0], [134.0, 9.0, 6.0]]) {
    lanternPost(ctx, qx, qz, phase);
  }
  const quayLight = new THREE.PointLight('#f5bc62', 3.0, 14);
  quayLight.position.set(130.0, 1.5, 6.0);
  scene.add(quayLight);

  // ------------------------------------------------------------------
  // East Pier Extension — the quay extends further out into the harbor sea
  // ------------------------------------------------------------------
  const extPlanks = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.22, 10.0), deckWood));
  extPlanks.position.set(144.0, PIER_DECK_Y - 0.11, 6.0);
  scene.add(extPlanks);
  for (const px of [137.0, 144.0, 151.0]) {
    for (const pz of [1.35, 10.65]) {
      const piling = castShadowMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.8, 7), railWood)
      );
      piling.position.set(px, PIER_DECK_Y - 0.9, pz);
      scene.add(piling);
    }
  }
  // Tip rail at the east end + side rails
  const extTipRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 10.0), railWood));
  extTipRail.position.set(151.88, PIER_DECK_Y + 0.82, 6.0);
  const extTipMidRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 10.0), railWood));
  extTipMidRail.position.set(151.88, PIER_DECK_Y + 0.44, 6.0);
  scene.add(extTipRail, extTipMidRail);
  for (let pz = 0.2; pz <= 11.8; pz += 1.9) {
    const tPost = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.94, 0.15), railWood));
    tPost.position.set(151.88, PIER_DECK_Y + 0.42, pz);
    scene.add(tPost);
  }
  worldCollision.addBox(151.88, 6.0, 0.18, 6.0, 'dock_rail', 0, 'dawnport_exp_east_pier_tip_rail');
  worldCollision.addWalkableDeck({
    id: 'dawnport_exp_east_pier',
    minX: 136.0,
    maxX: 152.0,
    minZ: 0.0,
    maxZ: 12.0,
    deckY: PIER_DECK_Y,
    entryZones: [{ minX: 135.5, maxX: 138.0, minZ: 0.5, maxZ: 11.5 }]
  });

  // Two more moored merchant ships in the harbor gaps beyond the east pier
  addMooredShip(148.0, -4.0, 'dawnport_exp_ship_c'); // beyond the north side of the east pier
  addMooredShip(148.0, 16.0, 'dawnport_exp_ship_d'); // beyond the south side of the east pier

  // Cargo on the east pier extension
  crateStack(ctx, 140.0, 5.0, 2, 'dawnport_exp_crates_pier_c');
  barrel(ctx, 145.0, 7.0, 'dawnport_exp_barrel_pier_c');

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
  addPropCol(worldCollision, 109.0, -8.0, 0.9, 0.7, 'dawnport_exp_coal_bunker');

  crateStack(ctx, 107.0, -7.0, 2, 'dawnport_exp_crates_smithing_a');
  crateStack(ctx, 112.5, -3.0, 2, 'dawnport_exp_crates_smithing_b');

  const trough = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.65), railWood));
  trough.position.set(110.5, townY + 0.1, -2.8);
  scene.add(trough);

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
  // E. Perimeter stone walls & gates (north, south, east; west open to wilderness)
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

  // North wall z = -28 (gate opening x in [98, 104])
  scene.add(wallMesh(85.0, -28.0, 13.0, WALL_THICKNESS), wallMesh(117.0, -28.0, 13.0, WALL_THICKNESS));
  addWallCol(worldCollision, 85.0, -28.0, 13.0, WALL_THICKNESS, 'dawnport_exp_north_wall_w');
  addWallCol(worldCollision, 117.0, -28.0, 13.0, WALL_THICKNESS, 'dawnport_exp_north_wall_e');
  addPillarCol(worldCollision, 98.6, -28.0, 'dawnport_exp_north_wall_pillar_w');
  addPillarCol(worldCollision, 103.4, -28.0, 'dawnport_exp_north_wall_pillar_e');
  for (const mx of [78.0, 84.0, 90.0, 108.0, 114.0, 120.0, 126.0]) merlon(mx, -28.0);
  cornerTower(72.0, -28.0, 'dawnport_exp_tower_nw');
  cornerTower(130.0, -28.0, 'dawnport_exp_tower_ne');

  // South wall z = 40 (gate opening x in [98, 106])
  scene.add(wallMesh(85.0, 40.0, 13.0, WALL_THICKNESS), wallMesh(117.0, 40.0, 13.0, WALL_THICKNESS));
  addWallCol(worldCollision, 85.0, 40.0, 13.0, WALL_THICKNESS, 'dawnport_exp_south_wall_w');
  addWallCol(worldCollision, 117.0, 40.0, 13.0, WALL_THICKNESS, 'dawnport_exp_south_wall_e');
  addPillarCol(worldCollision, 98.6, 40.0, 'dawnport_exp_south_wall_pillar_w');
  addPillarCol(worldCollision, 105.4, 40.0, 'dawnport_exp_south_wall_pillar_e');
  for (const mx of [78.0, 84.0, 90.0, 108.0, 114.0, 120.0, 126.0]) merlon(mx, 40.0);
  cornerTower(72.0, 40.0, 'dawnport_exp_tower_sw');
  cornerTower(130.0, 40.0, 'dawnport_exp_tower_se');

  // East wall x = 130 (gate opening z in [-4, 13] for the quay)
  scene.add(wallMesh(130.0, -16.0, WALL_THICKNESS, 12.0), wallMesh(130.0, 22.0, WALL_THICKNESS, 18.0));
  addWallCol(worldCollision, 130.0, -16.0, WALL_THICKNESS, 12.0, 'dawnport_exp_east_wall_n');
  addWallCol(worldCollision, 130.0, 22.0, WALL_THICKNESS, 18.0, 'dawnport_exp_east_wall_s');
  addPillarCol(worldCollision, 130.0, -4.0, 'dawnport_exp_east_gate_pillar_n');
  addPillarCol(worldCollision, 130.0, 13.0, 'dawnport_exp_east_gate_pillar_s');
  for (const mz of [-22.0, -10.0, 28.0, 34.0]) merlon(130.0, mz);

  // Wall lanterns along the north & south ramparts
  for (const wx of [79.0, 91.0, 113.0, 125.0]) {
    lanternPost(ctx, wx, -29.6, 10.0 + wx * 0.1);
    lanternPost(ctx, wx, 41.6, 11.0 + wx * 0.1);
  }

  // ------------------------------------------------------------------
  // F. Residential Ward — row cottages on the upper terrace north of the market
  // ------------------------------------------------------------------
  const residentialRoad = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(46.0, 0.05, 8.0), dawnStreet));
  residentialRoad.position.set(102.0, townY + 0.02, -12.0);
  residentialRoad.receiveShadow = true;
  scene.add(residentialRoad);

  const cottage = (x: number, z: number, id: string): void => {
    const grp = new THREE.Group();
    grp.position.set(x, townY, z);
    const base = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.8, 4.0), stone));
    base.position.y = 0.4;
    const walls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.6), plaster));
    walls.position.y = 2.2; // bottom 0.8 sits on the base top
    const roofMesh = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 4.2), roof));
    // Walls top at y = 0.8 + 2.8 = 3.6; seat roof flush: 3.6 + 0.25/2
    roofMesh.position.y = 3.725;
    const door = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.16), darkMetal));
    door.position.set(0, 1.55, 2.0);
    grp.add(base, walls, roofMesh, door);
    scene.add(grp);
    addBuildingCol(worldCollision, x, z, 2.5, 2.0, id);
  };
  for (const [cx, cz, id] of [
    [84.0, -14.0, 'dawnport_exp_cottage_1'],
    [116.0, -14.0, 'dawnport_exp_cottage_2'],
    [84.0, -9.0, 'dawnport_exp_cottage_3'],
    [120.0, -9.0, 'dawnport_exp_cottage_4'],
    [92.0, -12.0, 'dawnport_exp_cottage_5'],
    [112.0, -11.0, 'dawnport_exp_cottage_6']
  ] as Array<[number, number, string]>) {
    cottage(cx, cz, id);
  }

  // ------------------------------------------------------------------
  // G. Keep/Gatehouse — the north gate keep, flanking the open gate passage
  // ------------------------------------------------------------------
  const gatehouse = new THREE.Group();
  gatehouse.position.set(102.0, townY, -21.5);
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
  addBuildingCol(worldCollision, 102.0, -21.5, 6.5, 3.5, 'dawnport_exp_keep_gatehouse');

  const keepTower = (x: number, id: string): void => {
    const twr = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 6.0, 12), stone));
    twr.position.set(x, townY + 3.0, -28.0);
    const cap = castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.4, 12), roof));
    // Tower top at y = 3.0 + 6.0/2 = 6.0; seat cone flush: 6.0 + 1.4/2
    cap.position.set(x, townY + 6.7, -28.0);
    scene.add(twr, cap);
    worldCollision.addBox(x, -28.0, 1.6, 1.6, 'keep_wall', 0, id);
  };
  keepTower(97.0, 'dawnport_exp_keep_tower_w');  // west of the gate passage (x = 102)
  keepTower(107.0, 'dawnport_exp_keep_tower_e'); // east of the gate passage (x = 102)
}
