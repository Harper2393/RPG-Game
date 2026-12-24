import * as THREE from 'three';
import { CombatStyle, EnemyDef } from '../engine/types';
import { ProceduralTextureLibrary } from './ProceduralTextures';

export interface ArticulatedPlayerRig {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  capePivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  weaponMount: THREE.Group;
  swordGroup: THREE.Group;
  bowGroup: THREE.Group;
  staffGroup: THREE.Group;
  staffOrb: THREE.Mesh;
  shieldGroup: THREE.Group;
}

export interface PlayerAnimOptions {
  dt: number;
  time: number;
  isWalking: boolean;
  walkPhase: number;
  combatStyle: CombatStyle;
  attackPulse: number;
  gatherPulse: number;
}

export interface NpcModelSpec {
  id: string;
  name: string;
  robe: string;
  trim: string;
}

export interface ArticulatedNpcRig {
  id: string;
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  capePivot?: THREE.Group;
  floatingProp?: THREE.Object3D;
  phaseOffset: number;
}

export interface ArticulatedMonsterRig {
  enemyId: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  legs: THREE.Group[];
  arms: THREE.Group[];
  tailPivot?: THREE.Group;
  weaponPivot?: THREE.Group;
  hoverBaseY: number;
  hitRadius: number;
  barOffsetY: number;
  tagOffsetY: number;
  phaseOffset: number;
  isFloating: boolean;
}

export interface MonsterAnimOptions {
  time: number;
  isMoving: boolean;
  movePhase: number;
  attackPulse: number;
  isDead: boolean;
}

function setShadow(obj: THREE.Object3D, cast = true, receive = true): void {
  if (obj instanceof THREE.Mesh) {
    obj.castShadow = cast;
    obj.receiveShadow = receive;
  }
}

function applyShadowRecursive(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && !child.userData.isHitVolume) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function makeHitCylinder(radius: number, height: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10), mat);
  cyl.position.y = height * 0.5;
  cyl.userData.isHitVolume = true;
  cyl.castShadow = false;
  cyl.receiveShadow = false;
  return cyl;
}

function createShieldGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.34);
  shape.lineTo(0.24, 0.25);
  shape.quadraticCurveTo(0.25, -0.1, 0, -0.34);
  shape.quadraticCurveTo(-0.25, -0.1, -0.24, 0.25);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015
  });
  geo.center();
  return geo;
}

function createCapeGeometry(width: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 4, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const downT = 1 - (y + height / 2) / height;
    // Slight outward flare & billowing curve toward hem
    pos.setX(i, x * (1 + downT * 0.26));
    pos.setZ(i, -downT * downT * 0.16 - Math.cos(x * 3.0) * 0.025 * downT);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createArticulatedPlayer(textures: ProceduralTextureLibrary): ArticulatedPlayerRig {
  const root = new THREE.Group();
  const timber = textures.get('timber');

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c2cbd6',
    metalness: 0.78,
    roughness: 0.26
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#5a6370',
    metalness: 0.72,
    roughness: 0.34
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e5b84c',
    metalness: 0.78,
    roughness: 0.28
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    roughness: 0.74
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#543520',
    roughness: 0.85,
    ...(timber.bumpMap ? { bumpMap: timber.bumpMap, bumpScale: 0.02 } : {})
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: '#8e1f27',
    roughness: 0.88,
    side: THREE.DoubleSide
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e2c2a3', roughness: 0.68 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1a1a24' });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7e5330',
    roughness: 0.82,
    ...(timber.map ? { map: timber.map } : {})
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 1.5,
    roughness: 0.16,
    metalness: 0.25
  });

  // Legs (articulated hip pivots at y = 0.72)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.15, 0.72, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.34, 8), tunicMat);
    thigh.position.y = -0.17;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), steelMat);
    knee.position.set(0, -0.34, 0.02);
    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.28, 8), steelMat);
    greave.position.y = -0.49;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.26), leatherMat);
    boot.position.set(0, -0.65, 0.05);
    legPivot.add(thigh, knee, greave, boot);
    return legPivot;
  };
  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  root.add(leftLegPivot, rightLegPivot);

  // Torso pivot at waist/hips (y = 0.72)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  root.add(torsoPivot);

  // Tunic skirt / tassets
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.28, 10), tunicMat);
  skirt.position.y = 0.02;
  // Leather belt & brass buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.265, 0.1, 10), leatherMat);
  belt.position.y = 0.12;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.05), goldMat);
  buckle.position.set(0, 0.12, 0.25);

  // Sculpted steel cuirass over blue surcoat
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.23, 0.56, 10), steelMat);
  cuirass.position.y = 0.42;
  cuirass.scale.set(1.06, 1, 0.84);
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.12), darkSteelMat);
  chestPlate.position.set(0, 0.46, 0.19);
  const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
  chestEmblem.position.set(0, 0.47, 0.26);

  // Shoulder pauldrons with brass trim
  const buildPauldron = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      steelMat
    );
    dome.scale.set(1.05, 0.9, 1.0);
    dome.rotation.z = side * -0.45;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 6, 12), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.y = side * 0.45;
    rim.position.y = -0.02;
    p.add(dome, rim);
    p.position.set(side * 0.33, 0.62, 0);
    return p;
  };
  torsoPivot.add(skirt, belt, buckle, cuirass, chestPlate, chestEmblem, buildPauldron(-1), buildPauldron(1));

  // Flowing Cape pivot at upper back
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.65, -0.2);
  const capeMesh = new THREE.Mesh(createCapeGeometry(0.56, 0.86), capeMat);
  capeMesh.position.set(0, -0.42, -0.04);
  const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), goldMat);
  claspL.position.set(-0.18, 0.02, 0.02);
  const claspR = claspL.clone();
  claspR.position.x = 0.18;
  capePivot.add(capeMesh, claspL, claspR);
  torsoPivot.add(capePivot);

  // Head pivot (y = 0.72 relative to torso => 1.44 world)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.74, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), skinMat);
  neck.position.y = 0.02;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 10), skinMat);
  face.position.y = 0.2;
  face.scale.set(0.94, 1.04, 0.96);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  eyeL.position.set(-0.068, 0.21, 0.175);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;

  // Sculpted Knight Helm with open face visor & brass crest + plume
  const helmDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    steelMat
  );
  helmDome.position.set(0, 0.22, -0.01);
  const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 6, 14), goldMat);
  helmBand.rotation.x = Math.PI / 2;
  helmBand.position.set(0, 0.24, 0);
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.18), steelMat);
  cheekL.position.set(-0.18, 0.14, 0.02);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.18;
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.36), goldMat);
  crest.position.set(0, 0.44, -0.02);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 6), capeMat);
  plume.position.set(0, 0.42, -0.22);
  plume.rotation.x = -1.1;

  headPivot.add(neck, face, eyeL, eyeR, helmDome, helmBand, cheekL, cheekR, crest, plume);
  torsoPivot.add(headPivot);

  // Right Arm + Swappable Weapons (Sword, Bow, Staff)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.36, 0.56, 0);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.26, 8), tunicMat);
  rUpper.position.y = -0.13;
  const rGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.28, 8), darkSteelMat);
  rGauntlet.position.set(0, -0.34, 0.08);
  rGauntlet.rotation.x = -0.45;
  const rFist = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), leatherMat);
  rFist.position.set(0, -0.46, 0.16);
  rightArmPivot.add(rUpper, rGauntlet, rFist);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.45, 0.18);
  weaponMount.rotation.x = 0.55;
  rightArmPivot.add(weaponMount);

  // 1) Sculpted Longsword
  const swordGroup = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.22, 6), leatherMat);
  grip.position.y = -0.02;
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), goldMat);
  pommel.position.y = -0.15;
  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.048, 0.08), goldMat);
  crossguard.position.y = 0.09;
  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.028), steelMat);
  bladeBody.position.y = 0.5;
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.18, 4), steelMat);
  bladeTip.scale.set(1, 1, 0.35);
  bladeTip.rotation.y = Math.PI / 4;
  bladeTip.position.y = 0.98;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.036), darkSteelMat);
  fuller.position.y = 0.44;
  swordGroup.add(grip, pommel, crossguard, bladeBody, bladeTip, fuller);
  weaponMount.add(swordGroup);

  // 2) Recurve Oak Shortbow
  const bowGroup = new THREE.Group();
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.48, -0.12),
    new THREE.Vector3(0, -0.26, 0.1),
    new THREE.Vector3(0, 0, 0.18),
    new THREE.Vector3(0, 0.26, 0.1),
    new THREE.Vector3(0, 0.48, -0.12)
  ]);
  const bowLimb = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 14, 0.028, 6, false), woodMat);
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.96, 4),
    new THREE.MeshBasicMaterial({ color: '#e5e0d4' })
  );
  bowString.position.set(0, 0, -0.12);
  const nockedArrow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.65, 5), woodMat);
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.set(0, 0, 0.14);
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.1, 4), steelMat);
  arrowTip.rotation.x = Math.PI / 2;
  arrowTip.position.set(0, 0, 0.48);
  bowGroup.add(bowLimb, bowString, nockedArrow, arrowTip);
  bowGroup.position.set(0.02, 0.06, 0.14);
  bowGroup.visible = false;
  weaponMount.add(bowGroup);

  // 3) Runic Crystal Staff
  const staffGroup = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.55, 7), woodMat);
  shaft.position.y = 0.4;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 10), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.15;
  const staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), crystalMat);
  staffOrb.position.y = 1.3;
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.012, 6, 16),
    new THREE.MeshBasicMaterial({ color: '#a5f3fc' })
  );
  halo.position.y = 1.3;
  halo.rotation.x = 0.6;
  staffGroup.add(shaft, collar, staffOrb, halo);
  staffGroup.visible = false;
  weaponMount.add(staffGroup);

  torsoPivot.add(rightArmPivot);

  // Left Arm + Heraldic Kite/Heater Shield
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.36, 0.56, 0);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.26, 8), tunicMat);
  lUpper.position.y = -0.13;
  const lGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.28, 8), darkSteelMat);
  lGauntlet.position.set(0, -0.34, 0.08);
  lGauntlet.rotation.x = -0.45;
  const lFist = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), leatherMat);
  lFist.position.set(0, -0.46, 0.16);

  const shieldGroup = new THREE.Group();
  const shieldWoodMat = new THREE.MeshStandardMaterial({
    color: '#6d4426',
    roughness: 0.78,
    ...(timber.map ? { map: timber.map } : {})
  });
  const shieldBody = new THREE.Mesh(createShieldGeometry(), shieldWoodMat);
  const shieldRim = new THREE.Mesh(createShieldGeometry(), goldMat);
  shieldRim.scale.set(1.09, 1.07, 0.55);
  shieldRim.position.z = -0.01;
  const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), goldMat);
  shieldBoss.scale.set(1, 1, 0.45);
  shieldBoss.position.z = 0.045;
  const shieldStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.07), capeMat);
  shieldStripe.position.z = 0.015;
  shieldGroup.add(shieldRim, shieldBody, shieldStripe, shieldBoss);
  shieldGroup.position.set(-0.11, -0.28, 0.16);
  shieldGroup.rotation.y = -0.35;

  leftArmPivot.add(lUpper, lGauntlet, lFist, shieldGroup);
  torsoPivot.add(leftArmPivot);

  applyShadowRecursive(root);

  return {
    root,
    torsoPivot,
    headPivot,
    capePivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    weaponMount,
    swordGroup,
    bowGroup,
    staffGroup,
    staffOrb,
    shieldGroup
  };
}

export function animatePlayer(rig: ArticulatedPlayerRig, opts: PlayerAnimOptions): void {
  const { time, isWalking, walkPhase, combatStyle, attackPulse, gatherPulse } = opts;

  const isRanged = combatStyle === 'ranged_accurate' || combatStyle === 'longrange';
  const isMagic = combatStyle === 'magic_autocast';
  rig.swordGroup.visible = !isRanged && !isMagic;
  rig.shieldGroup.visible = !isRanged && !isMagic;
  rig.bowGroup.visible = isRanged;
  rig.staffGroup.visible = isMagic;

  // Idle breathing & cape sway
  const breath = Math.sin(time * 2.4);
  rig.torsoPivot.position.y = 0.72 + (isWalking ? Math.abs(Math.sin(walkPhase)) * 0.055 : breath * 0.018);
  rig.capePivot.rotation.x = 0.14 + (isWalking ? 0.34 + Math.sin(walkPhase * 2) * 0.08 : Math.sin(time * 1.9) * 0.06);
  rig.headPivot.rotation.y = Math.sin(time * 0.85) * 0.06;

  if (isWalking) {
    const stride = Math.sin(walkPhase);
    rig.leftLegPivot.rotation.x = stride * 0.62;
    rig.rightLegPivot.rotation.x = -stride * 0.62;
    rig.leftArmPivot.rotation.x = -stride * 0.48;
    rig.rightArmPivot.rotation.x = stride * 0.42;
    rig.torsoPivot.rotation.x = 0.12;
  } else {
    rig.leftLegPivot.rotation.x *= 0.82;
    rig.rightLegPivot.rotation.x *= 0.82;
    rig.leftArmPivot.rotation.x = breath * 0.03;
    rig.rightArmPivot.rotation.x = -breath * 0.03;
    rig.torsoPivot.rotation.x = 0;
  }

  // Distinct combat attack swing/release animation (attackPulse: 1 -> 0)
  if (attackPulse > 0.01) {
    const swing = Math.sin(attackPulse * Math.PI);
    if (isRanged) {
      rig.rightArmPivot.rotation.x = -1.25 - swing * 0.25;
      rig.leftArmPivot.rotation.x = -1.2;
      rig.torsoPivot.rotation.y = -0.32 * swing;
    } else if (isMagic) {
      rig.rightArmPivot.rotation.x = -1.05 * swing;
      rig.staffOrb.scale.setScalar(1 + swing * 0.65);
      rig.torsoPivot.rotation.y = 0.22 * swing;
    } else {
      // Diagonal sword cleave + defensive shield brace
      rig.rightArmPivot.rotation.x = -1.75 * swing + 0.35 * (1 - swing);
      rig.rightArmPivot.rotation.z = -0.45 * swing;
      rig.leftArmPivot.rotation.x = -0.48 * swing;
      rig.torsoPivot.rotation.y = 0.38 * swing - 0.18;
    }
  } else if (gatherPulse > 0.01) {
    const chop = Math.abs(Math.sin(gatherPulse));
    rig.rightArmPivot.rotation.x = -0.35 - chop * 0.95;
    rig.leftArmPivot.rotation.x = -0.25 - chop * 0.3;
    rig.torsoPivot.rotation.x = 0.12 * chop;
    rig.torsoPivot.rotation.y = 0;
    rig.staffOrb.scale.setScalar(1);
  } else {
    rig.rightArmPivot.rotation.z = -0.06;
    rig.torsoPivot.rotation.y = 0;
    rig.staffOrb.scale.setScalar(1 + Math.sin(time * 4.2) * 0.08);
  }
}

export function createArticulatedNpc(
  spec: NpcModelSpec,
  textures: ProceduralTextureLibrary
): ArticulatedNpcRig {
  const root = new THREE.Group();
  const timber = textures.get('timber');
  const robeMat = new THREE.MeshStandardMaterial({ color: spec.robe, roughness: 0.82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: 0.56, metalness: 0.18 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e2c2a3', roughness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2b221d', roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#734b2b',
    roughness: 0.84,
    ...(timber.map ? { map: timber.map } : {})
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#b4bcc7', metalness: 0.76, roughness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.76, roughness: 0.3 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b1a20' });

  // Lower robe / legs base
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.78, 10), robeMat);
  skirt.position.y = 0.39;
  root.add(skirt);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.76, 0);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.48, 10), robeMat);
  chest.position.y = 0.22;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 6, 12), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.44;
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.255, 0.09, 10), trimMat);
  sash.position.y = 0.04;
  torsoPivot.add(chest, collar, sash);
  root.add(torsoPivot);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.52, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 10), skinMat);
  head.position.y = 0.16;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
  eyeL.position.set(-0.065, 0.18, 0.17);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.065;
  headPivot.add(head, eyeL, eyeR);
  torsoPivot.add(headPivot);

  // Jointed arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 0.4, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.42, 8), robeMat);
    sleeve.position.y = -0.2;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), skinMat);
    hand.position.y = -0.43;
    pivot.add(sleeve, hand);
    return pivot;
  };
  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  torsoPivot.add(leftArmPivot, rightArmPivot);

  let capePivot: THREE.Group | undefined;
  let floatingProp: THREE.Object3D | undefined;

  if (spec.id === 'aldric') {
    // Captain helm, plume, flowing blue cape, gold pauldrons & halberd
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      steelMat
    );
    helm.position.y = 0.19;
    const plume = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.2, 0.36),
      new THREE.MeshStandardMaterial({ color: '#9f2a2a', roughness: 0.72 })
    );
    plume.position.set(0, 0.39, -0.02);
    headPivot.add(helm, plume);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.44, -0.19);
    const cape = new THREE.Mesh(
      createCapeGeometry(0.54, 0.85),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.85, side: THREE.DoubleSide })
    );
    cape.position.y = -0.42;
    capePivot.add(cape);
    torsoPivot.add(capePivot);

    const pL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), goldMat);
    pL.position.set(-0.29, 0.44, 0);
    const pR = pL.clone();
    pR.position.x = 0.29;
    torsoPivot.add(pL, pR);

    const halberdShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.05, 6), woodMat);
    halberdShaft.position.set(0.05, 0.25, 0.12);
    const halberdHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.04), steelMat);
    halberdHead.position.set(0.12, 1.05, 0.12);
    const halberdTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 4), steelMat);
    halberdTip.position.set(0.05, 1.35, 0.12);
    rightArmPivot.add(halberdShaft, halberdHead, halberdTip);
  } else if (spec.id === 'torin') {
    // Beard, leather apron, forge hammer
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 7), new THREE.MeshStandardMaterial({ color: '#4d3726', roughness: 0.9 }));
    beard.rotation.x = Math.PI;
    beard.position.set(0, 0.0, 0.12);
    headPivot.add(beard);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.08), darkMat);
    apron.position.set(0, 0.56, 0.27);
    root.add(apron);

    const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6), woodMat);
    hHandle.position.set(0, -0.35, 0.26);
    hHandle.rotation.x = 0.95;
    const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.15), steelMat);
    hHead.position.set(0, -0.1, 0.52);
    rightArmPivot.add(hHandle, hHead);
  } else if (spec.id === 'elara') {
    // Warm apron, hair bun, hearth ladle
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.66, 0.08), trimMat);
    apron.position.set(0, 0.5, 0.26);
    root.add(apron);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 8), woodMat);
    hair.position.set(0, 0.2, -0.05);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), woodMat);
    bun.position.set(0, 0.26, -0.22);
    headPivot.add(hair, bun);

    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 6), woodMat);
    ladle.position.set(0, -0.32, 0.22);
    ladle.rotation.x = 0.9;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), steelMat);
    bowl.scale.set(1, 0.55, 1);
    bowl.position.set(0, -0.16, 0.48);
    rightArmPivot.add(ladle, bowl);
  } else if (spec.id === 'veylan') {
    // Scout hood, cloak, quiver, recurve bow & arcane clasp
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 8), robeMat);
    hood.position.set(0, 0.34, -0.04);
    hood.rotation.x = -0.24;
    headPivot.add(hood);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.44, -0.19);
    const cloak = new THREE.Mesh(createCapeGeometry(0.52, 0.82), robeMat);
    cloak.position.y = -0.4;
    capePivot.add(cloak);
    torsoPivot.add(capePivot);

    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.42, -0.08),
      new THREE.Vector3(0, -0.2, 0.12),
      new THREE.Vector3(0, 0, 0.16),
      new THREE.Vector3(0, 0.2, 0.12),
      new THREE.Vector3(0, 0.42, -0.08)
    ]);
    const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 10, 0.025, 6, false), woodMat);
    bow.position.set(-0.04, -0.32, 0.2);
    bow.rotation.y = 0.25;
    leftArmPivot.add(bow);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: '#67e8f9' })
    );
    crystal.position.set(0, -0.35, 0.18);
    rightArmPivot.add(crystal);
    floatingProp = crystal;
  } else if (spec.id === 'mirabel') {
    // Arcane brimmed hat, glowing crystal staff, floating tome
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 10), robeMat);
    brim.position.y = 0.33;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.56, 8), robeMat);
    cone.position.set(0, 0.6, -0.02);
    cone.rotation.x = -0.12;
    headPivot.add(brim, cone);

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.75, 6), woodMat);
    staff.position.set(0.04, 0.05, 0.12);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: '#c4b5fd' })
    );
    orb.position.set(0.04, 0.96, 0.12);
    rightArmPivot.add(staff, orb);

    const tome = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.32), trimMat);
    tome.position.set(-0.32, 1.18, 0.34);
    tome.rotation.x = 0.4;
    root.add(tome);
    floatingProp = tome;
  } else if (spec.id === 'garrick') {
    // Feathered merchant cap, crimson doublet trim, gold satchel
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.16, 8), darkMat);
    cap.position.y = 0.32;
    const feather = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.09), goldMat);
    feather.position.set(0.18, 0.45, -0.03);
    feather.rotation.z = -0.38;
    headPivot.add(cap, feather);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.16), woodMat);
    satchel.position.set(-0.22, 0.72, 0.14);
    const coins = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), goldMat);
    coins.position.set(-0.22, 0.85, 0.14);
    root.add(satchel, coins);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.24), woodMat);
    pack.position.set(0, 0.16, -0.28);
    torsoPivot.add(pack);
  }

  // Generous invisible touch cylinder
  root.add(makeHitCylinder(0.62, 1.85));
  applyShadowRecursive(root);

  const hash = spec.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    id: spec.id,
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    capePivot,
    floatingProp,
    phaseOffset: (hash % 17) * 0.37
  };
}

export function animateNpc(rig: ArticulatedNpcRig, time: number): void {
  const t = time + rig.phaseOffset;
  rig.torsoPivot.position.y = 0.76 + Math.sin(t * 1.9) * 0.02;
  rig.headPivot.rotation.y = Math.sin(t * 0.72) * 0.16;
  rig.leftArmPivot.rotation.x = Math.sin(t * 1.4) * 0.06;
  rig.rightArmPivot.rotation.x = Math.cos(t * 1.25) * 0.06;
  if (rig.capePivot) {
    rig.capePivot.rotation.x = 0.1 + Math.sin(t * 2.1) * 0.05;
  }
  if (rig.floatingProp) {
    rig.floatingProp.rotation.y = t * 1.2;
  }
}

export function createArticulatedMonster(
  enemyId: string,
  enemyDef: EnemyDef,
  textures: ProceduralTextureLibrary
): ArticulatedMonsterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  let tailPivot: THREE.Group | undefined;
  let weaponPivot: THREE.Group | undefined;
  let hoverBaseY = 0;
  let hitRadius = 0.75;
  let hitHeight = 1.6;
  let barOffsetY = 2.62;
  let tagOffsetY = 2.92;
  let isFloating = false;

  const timber = textures.get('timber');
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#6e4729',
    roughness: 0.85,
    ...(timber.map ? { map: timber.map } : {})
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#3b3f48', metalness: 0.72, roughness: 0.42 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#b8c0cc', metalness: 0.8, roughness: 0.28 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', metalness: 0.76, roughness: 0.3 });

  root.add(bodyPivot);

  if (enemyId === 'field_rat') {
    hitRadius = 0.72;
    hitHeight = 0.95;
    barOffsetY = 1.95;
    tagOffsetY = 2.2;
    const furMat = new THREE.MeshStandardMaterial({ color: '#7a6552', roughness: 0.92 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#9c8672', roughness: 0.9 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#cc938e', roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), furMat);
    torso.scale.set(0.84, 0.7, 1.38);
    torso.position.set(0, 0.28, -0.02);
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), furMat);
    haunch.position.set(0, 0.26, -0.34);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 6), bellyMat);
    belly.scale.set(0.9, 0.55, 1.25);
    belly.position.set(0, 0.18, 0);
    bodyPivot.add(torso, haunch, belly);

    headPivot.position.set(0, 0.28, 0.38);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.36, 7), furMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.02, 0.16);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), earMat);
    nose.position.set(0, -0.02, 0.34);
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 8), earMat);
    earL.rotation.x = Math.PI / 2.6;
    earL.position.set(-0.14, 0.16, -0.02);
    const earR = earL.clone();
    earR.position.x = 0.14;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), eyeMat);
    eyeL.position.set(-0.095, 0.055, 0.12);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.095;
    // Whiskers
    for (const side of [-1, 1]) {
      for (const tilt of [-0.18, 0.18]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 4), bellyMat);
        w.rotation.z = Math.PI / 2 + tilt * side;
        w.position.set(side * 0.12, -0.02 + tilt * 0.08, 0.24);
        headPivot.add(w);
      }
    }
    headPivot.add(snout, nose, earL, earR, eyeL, eyeR);
    bodyPivot.add(headPivot);

    // 4 scampering legs
    for (const [lx, lz] of [
      [-0.17, 0.2],
      [0.17, 0.2],
      [-0.19, -0.26],
      [0.19, -0.26]
    ]) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.18, lz);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.18, 6), furMat);
      limb.position.y = -0.08;
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.13), earMat);
      paw.position.set(0, -0.15, 0.03);
      lp.add(limb, paw);
      bodyPivot.add(lp);
      legs.push(lp);
    }

    // Segmented whipping tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.23, -0.5);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 0.34, 6), earMat);
    t1.rotation.x = -Math.PI / 2.2;
    t1.position.set(0, -0.02, -0.16);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 0.36, 6), earMat);
    t2.rotation.x = -Math.PI / 2.6;
    t2.position.set(0, -0.04, -0.46);
    tailPivot.add(t1, t2);
    bodyPivot.add(tailPivot);
  } else if (enemyId === 'goblin_raider') {
    hitRadius = 0.72;
    hitHeight = 1.45;
    barOffsetY = 2.28;
    tagOffsetY = 2.54;
    const skinMat = new THREE.MeshStandardMaterial({ color: '#5c7c36', roughness: 0.85 });
    const loinMat = new THREE.MeshStandardMaterial({ color: '#694426', roughness: 0.92 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.56, 8), skinMat);
    torso.position.set(0, 0.68, 0.05);
    torso.rotation.x = 0.24; // hunched posture
    const loin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.36), loinMat);
    loin.position.set(0, 0.42, 0);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.38), loinMat);
    strap.position.set(0, 0.72, 0.04);
    strap.rotation.z = 0.48;
    bodyPivot.add(torso, loin, strap);

    headPivot.position.set(0, 1.0, 0.14);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), skinMat);
    skull.position.y = 0.12;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), skinMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.1, 0.24);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 4), skinMat);
    earL.rotation.z = Math.PI / 2.2;
    earL.position.set(-0.28, 0.15, -0.02);
    const earR = earL.clone();
    earR.rotation.z = -Math.PI / 2.2;
    earR.position.x = 0.28;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
    eyeL.position.set(-0.08, 0.16, 0.19);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    headPivot.add(skull, nose, earL, earR, eyeL, eyeR);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1]) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.14, 0.38, 0);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.38, 6), skinMat);
      l.position.y = -0.19;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 0.88, 0.08);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.44, 6), skinMat);
      a.position.y = -0.2;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const club = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.042, 0.72, 7), woodMat);
        club.position.set(0, -0.14, 0.26);
        club.rotation.x = 0.9;
        const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), ironMat);
        spike1.position.set(0.08, -0.02, 0.45);
        spike1.rotation.z = -Math.PI / 2;
        const spike2 = spike1.clone();
        spike2.position.x = -0.08;
        spike2.rotation.z = Math.PI / 2;
        weaponPivot.add(club, spike1, spike2);
        ap.add(weaponPivot);
      } else {
        const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 9), woodMat);
        buckler.rotation.z = Math.PI / 2;
        buckler.position.set(-0.08, -0.26, 0.14);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), ironMat);
        boss.position.set(-0.12, -0.26, 0.14);
        ap.add(buckler, boss);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'dire_wolf') {
    hitRadius = 0.82;
    hitHeight = 1.3;
    barOffsetY = 2.2;
    tagOffsetY = 2.46;
    const coatMat = new THREE.MeshStandardMaterial({ color: '#5c5854', roughness: 0.9 });
    const maneMat = new THREE.MeshStandardMaterial({ color: '#3b3735', roughness: 0.95 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const fangMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), maneMat);
    chest.scale.set(0.92, 0.95, 1.2);
    chest.position.set(0, 0.62, 0.24);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8), coatMat);
    back.rotation.x = Math.PI / 2;
    back.position.set(0, 0.58, -0.22);
    bodyPivot.add(chest, back);

    headPivot.position.set(0, 0.72, 0.62);
    const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), coatMat);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.34), coatMat);
    muzzle.position.set(0, -0.04, 0.24);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), maneMat);
    earL.position.set(-0.14, 0.24, -0.04);
    const earR = earL.clone();
    earR.position.x = 0.14;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
    eyeL.position.set(-0.1, 0.08, 0.18);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    const fL = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 4), fangMat);
    fL.rotation.x = Math.PI;
    fL.position.set(-0.07, -0.14, 0.34);
    const fR = fL.clone();
    fR.position.x = 0.07;
    headPivot.add(cranium, muzzle, earL, earR, eyeL, eyeR, fL, fR);
    bodyPivot.add(headPivot);

    for (const [lx, lz] of [
      [-0.2, 0.36],
      [0.2, 0.36],
      [-0.2, -0.44],
      [0.2, -0.44]
    ]) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.5, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.5, 6), coatMat);
      leg.position.y = -0.25;
      lp.add(leg);
      bodyPivot.add(lp);
      legs.push(lp);
    }

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.56, -0.58);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 6), maneMat);
    tail.rotation.x = -Math.PI / 2.6;
    tail.position.set(0, -0.04, -0.28);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);
  } else if (enemyId === 'skeleton_archer') {
    hitRadius = 0.72;
    hitHeight = 1.82;
    barOffsetY = 2.64;
    tagOffsetY = 2.92;
    const boneMat = new THREE.MeshStandardMaterial({ color: '#ddd4c1', roughness: 0.74 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), boneMat);
    pelvis.position.y = 0.78;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 6), boneMat);
    spine.position.y = 1.08;
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.19 - r * 0.02, 0.026, 6, 12, Math.PI * 1.45), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.22;
      rib.position.y = 1.05 + r * 0.12;
      bodyPivot.add(rib);
    }
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.52, 6), woodMat);
    quiver.position.set(-0.14, 1.15, -0.2);
    quiver.rotation.z = 0.35;
    bodyPivot.add(pelvis, spine, quiver);

    headPivot.position.set(0, 1.44, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), boneMat);
    skull.position.y = 0.16;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.18), boneMat);
    jaw.position.set(0, 0.02, 0.06);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat);
    eyeL.position.set(-0.07, 0.18, 0.175);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.07;
    headPivot.add(skull, jaw, eyeL, eyeR);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1]) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.12, 0.78, 0);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.76, 6), boneMat);
      b.position.y = -0.38;
      lp.add(b);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.28, 1.32, 0);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.52, 6), boneMat);
      a.position.y = -0.24;
      ap.add(a);
      if (side === -1) {
        weaponPivot = new THREE.Group();
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.45, -0.08),
          new THREE.Vector3(0, 0, 0.18),
          new THREE.Vector3(0, 0.45, -0.08)
        ]);
        const bow = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.022, 5, false), woodMat);
        bow.position.set(0, -0.25, 0.25);
        weaponPivot.add(bow);
        ap.add(weaponPivot);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'highway_bandit') {
    hitRadius = 0.72;
    hitHeight = 1.85;
    barOffsetY = 2.66;
    tagOffsetY = 2.94;
    const coatMat = new THREE.MeshStandardMaterial({ color: '#3b2b26', roughness: 0.88 });
    const maskMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d8b498', roughness: 0.7 });

    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.84, 9), coatMat);
    coat.position.y = 0.88;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 9), ironMat);
    belt.position.y = 0.72;
    bodyPivot.add(coat, belt);

    headPivot.position.set(0, 1.38, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 9, 8), skinMat);
    head.position.y = 0.16;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.44, 8), coatMat);
    hood.position.set(0, 0.28, -0.04);
    hood.rotation.x = -0.22;
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.22), maskMat);
    mask.position.set(0, 0.08, 0.12);
    headPivot.add(head, hood, mask);
    bodyPivot.add(headPivot);

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.32, -0.18);
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.04), maskMat);
    scarf.position.y = -0.28;
    scarf.rotation.x = 0.22;
    tailPivot.add(scarf);
    bodyPivot.add(tailPivot);

    for (const side of [-1, 1]) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.13, 0.62, 0);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.62, 6), coatMat);
      l.position.y = -0.31;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 1.24, 0);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.46, 6), coatMat);
      a.position.y = -0.22;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.09), steelMat);
        blade.position.set(0, -0.18, 0.28);
        blade.rotation.x = 1.05;
        weaponPivot.add(blade);
        ap.add(weaponPivot);
      } else {
        const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.36, 4), steelMat);
        dagger.position.set(0, -0.32, 0.18);
        dagger.rotation.x = Math.PI / 2;
        ap.add(dagger);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'dark_cultist') {
    hitRadius = 0.75;
    hitHeight = 1.92;
    barOffsetY = 2.74;
    tagOffsetY = 3.02;
    const robeMat = new THREE.MeshStandardMaterial({ color: '#2e1d3e', roughness: 0.88 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    const orbMat = new THREE.MeshStandardMaterial({
      color: '#d8b4fe',
      emissive: '#9333ea',
      emissiveIntensity: 1.8,
      roughness: 0.2
    });

    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 1.32, 10), robeMat);
    robe.position.y = 0.66;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 14), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.25;
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.22, 8), goldMat);
    mantle.position.y = 1.24;
    bodyPivot.add(robe, trim, mantle);

    headPivot.position.set(0, 1.4, 0);
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 8), robeMat);
    cowl.position.set(0, 0.26, -0.02);
    const shadowFace = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: '#09060d' }));
    shadowFace.position.set(0, 0.14, 0.04);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
    eyeL.position.set(-0.06, 0.15, 0.17);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    headPivot.add(cowl, shadowFace, eyeL, eyeR);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1]) {
      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 1.22, 0.06);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.46, 7), robeMat);
      sleeve.position.y = -0.2;
      ap.add(sleeve);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 1.65, 6), ironMat);
        staff.position.set(0.05, 0.12, 0.18);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), orbMat);
        orb.position.set(0.05, 1.0, 0.18);
        weaponPivot.add(staff, orb);
        ap.add(weaponPivot);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'frost_wraith') {
    isFloating = true;
    hoverBaseY = 0.38;
    hitRadius = 0.8;
    hitHeight = 2.05;
    barOffsetY = 2.92;
    tagOffsetY = 3.2;
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#0284c7',
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });

    const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), iceMat);
    torso.scale.set(1.0, 1.35, 0.72);
    torso.position.y = 1.05;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), coreMat);
    core.position.set(0, 1.08, 0.14);
    bodyPivot.add(torso, core);

    // Billowing tattered spirit tails
    tailPivot = new THREE.Group();
    tailPivot.position.y = 0.7;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.82, 5), iceMat);
      tail.rotation.x = Math.PI;
      tail.position.set(Math.cos(ang) * 0.18, -0.35, Math.sin(ang) * 0.14);
      tailPivot.add(tail);
    }
    bodyPivot.add(tailPivot);

    headPivot.position.set(0, 1.56, 0);
    const helm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), iceMat);
    for (let c = 0; c < 5; c++) {
      const ang = (c / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 4), coreMat);
      spike.position.set(Math.cos(ang) * 0.18, 0.24, Math.sin(ang) * 0.18);
      headPivot.add(spike);
    }
    headPivot.add(helm);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1]) {
      const ap = new THREE.Group();
      ap.position.set(side * 0.42, 1.24, 0.06);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.56, 6), iceMat);
      arm.position.y = -0.22;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), coreMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(0, -0.45, 0.18);
      ap.add(arm, claw);
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else {
    // Articulated fallback for any additional EnemyDef
    const bodyMat = new THREE.MeshStandardMaterial({ color: enemyDef.color, roughness: 0.78 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.85, 8), bodyMat);
    torso.position.y = 0.88;
    headPivot.position.set(0, 1.42, 0);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), bodyMat);
    headPivot.add(head);
    bodyPivot.add(torso, headPivot);
    for (const side of [-1, 1]) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.16, 0.5, 0);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 6), bodyMat);
      l.position.y = -0.25;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.36, 1.2, 0);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.52, 6), bodyMat);
      a.position.y = -0.26;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.12), steelMat);
        blade.position.set(0, -0.1, 0.24);
        blade.rotation.x = 0.9;
        weaponPivot.add(blade);
        ap.add(weaponPivot);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  }

  // Generous invisible touch hit volume
  const hitCyl = makeHitCylinder(hitRadius, hitHeight);
  root.add(hitCyl);

  applyShadowRecursive(root);
  setShadow(hitCyl, false, false);

  const phaseOffset = enemyId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.19;
  return {
    enemyId,
    root,
    bodyPivot,
    headPivot,
    legs,
    arms,
    tailPivot,
    weaponPivot,
    hoverBaseY,
    hitRadius,
    barOffsetY,
    tagOffsetY,
    phaseOffset,
    isFloating
  };
}

export function animateMonster(rig: ArticulatedMonsterRig, opts: MonsterAnimOptions): void {
  const { time, isMoving, movePhase, attackPulse, isDead } = opts;
  const t = time + rig.phaseOffset;

  if (isDead) {
    rig.bodyPivot.rotation.x = -Math.PI * 0.42;
    rig.bodyPivot.position.y = -0.18;
    return;
  }

  rig.bodyPivot.rotation.x = 0;
  if (rig.isFloating) {
    rig.bodyPivot.position.y = rig.hoverBaseY + Math.sin(t * 2.8) * 0.14;
  } else {
    rig.bodyPivot.position.y = isMoving
      ? Math.abs(Math.sin(movePhase)) * 0.06
      : Math.sin(t * 2.4) * 0.025;
  }

  for (let i = 0; i < rig.legs.length; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const alt = i >= 2 ? -1 : 1;
    rig.legs[i].rotation.x = isMoving ? Math.sin(movePhase) * 0.58 * sign * alt : 0;
  }

  for (let i = 0; i < rig.arms.length; i++) {
    const sign = i % 2 === 0 ? -1 : 1;
    if (attackPulse > 0.01 && i === rig.arms.length - 1) {
      rig.arms[i].rotation.x = -1.25 * Math.sin(attackPulse * Math.PI);
    } else {
      rig.arms[i].rotation.x = isMoving
        ? Math.sin(movePhase) * 0.35 * sign
        : Math.sin(t * 2.2 + i) * 0.08;
    }
  }

  if (rig.tailPivot) {
    rig.tailPivot.rotation.y = Math.sin(t * (isMoving ? 9.5 : 4.2)) * 0.32;
  }
  if (rig.weaponPivot && attackPulse > 0.01) {
    rig.weaponPivot.rotation.x = -0.85 * Math.sin(attackPulse * Math.PI);
  } else if (rig.weaponPivot) {
    rig.weaponPivot.rotation.x = Math.sin(t * 2.5) * 0.08;
  }
  rig.headPivot.rotation.y = Math.sin(t * 1.1) * 0.1;
}
