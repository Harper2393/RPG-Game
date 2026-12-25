import * as THREE from 'three';
import { DEFAULT_CHARACTER_APPEARANCE } from '../engine/state';
import { CharacterAppearance, CombatStyle, EnemyDef, HairStyle } from '../engine/types';
import { ProceduralTextureLibrary } from './ProceduralTextures';
import { applyTwilightShader } from './TwilightShader';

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
  tunicMat: THREE.MeshStandardMaterial;
  capeMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  browMat: THREE.MeshStandardMaterial;
  hoodGroup: THREE.Group;
  helmGroup: THREE.Group;
  hairGroup: THREE.Group;
  hairStyles: Record<HairStyle, THREE.Group>;
  capeMesh: THREE.Mesh;
  capeBasePositions: Float32Array;
  hoodLiningMat?: THREE.MeshStandardMaterial;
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
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 12), mat);
  cyl.position.y = height * 0.5;
  cyl.userData.isHitVolume = true;
  cyl.castShadow = false;
  cyl.receiveShadow = false;
  return cyl;
}

function actorMat(
  params: THREE.MeshStandardMaterialParameters,
  rimStrength = 0.56,
  shadowStrength = 0.38,
  celSpecular = 0.28
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ ...params, flatShading: false });
  applyTwilightShader(mat, { rimStrength, shadowStrength, celSpecular });
  return mat;
}

function fabricMaps(textures: ProceduralTextureLibrary): Partial<THREE.MeshStandardMaterialParameters> {
  const fab = textures.get('fabric');
  return {
    ...(fab.map ? { map: fab.map } : {}),
    ...(fab.normalMap ? { normalMap: fab.normalMap, normalScale: new THREE.Vector2(0.2, 0.2) } : {}),
    ...(fab.bumpMap ? { bumpMap: fab.bumpMap, bumpScale: 0.015 } : {}),
    ...(fab.roughnessMap ? { roughnessMap: fab.roughnessMap } : {})
  };
}

function woodMaps(textures: ProceduralTextureLibrary, key: 'timber' | 'bark' = 'timber'): Partial<THREE.MeshStandardMaterialParameters> {
  const tex = textures.get(key);
  return {
    ...(tex.map ? { map: tex.map } : {}),
    ...(tex.normalMap ? { normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) } : {}),
    ...(tex.bumpMap ? { bumpMap: tex.bumpMap, bumpScale: 0.025 } : {}),
    ...(tex.roughnessMap ? { roughnessMap: tex.roughnessMap } : {})
  };
}

function createSculptedHeadGeometry(radialSegs = 20): THREE.LatheGeometry {
  // Contoured jawline -> cheekbones -> temples -> crown
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.012),
    new THREE.Vector2(0.118, 0.052),
    new THREE.Vector2(0.156, 0.112),
    new THREE.Vector2(0.178, 0.178),
    new THREE.Vector2(0.188, 0.245),
    new THREE.Vector2(0.18, 0.312),
    new THREE.Vector2(0.145, 0.368),
    new THREE.Vector2(0.088, 0.402),
    new THREE.Vector2(0.0, 0.415)
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Taper chin slightly forward and narrower across jaw
    const jawT = Math.max(0, 1 - y / 0.16);
    const frontBias = z > 0 ? 1 + jawT * 0.14 : 1 - jawT * 0.08;
    const widthScale = 0.94 - jawT * 0.14;
    pos.setXYZ(i, x * widthScale, y, z * 1.04 * frontBias);
  }
  geo.computeVertexNormals();
  return geo;
}

function createTaperedHairLockGeo(
  curve: THREE.CatmullRomCurve3,
  width: number,
  thickness: number,
  segs = 10
): THREE.BufferGeometry {
  // Smooth-shaded lenticular diamond/hex blade lock tapering cleanly to a crisp point
  const ringPts = 6;
  const positions: number[] = [];
  const indices: number[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    let side = new THREE.Vector3().crossVectors(tangent, worldUp);
    if (side.lengthSq() < 0.001) {
      side = new THREE.Vector3().crossVectors(tangent, altUp);
    }
    side.normalize();
    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();

    // Gently swell near root-mid, taper sharply to point at tip
    const taper = t < 0.22 ? 0.58 + (t / 0.22) * 0.42 : Math.pow(Math.max(0, 1 - (t - 0.22) / 0.78), 0.78);
    const hw = width * 0.5 * taper;
    const ht = thickness * 0.5 * taper;

    for (let j = 0; j < ringPts; j++) {
      const ang = (j / ringPts) * Math.PI * 2;
      const sx = Math.cos(ang) * hw;
      const ny = Math.sin(ang) * ht;
      positions.push(
        p.x + side.x * sx + normal.x * ny,
        p.y + side.y * sx + normal.y * ny,
        p.z + side.z * sx + normal.z * ny
      );
    }
  }

  for (let i = 0; i < segs; i++) {
    const rowA = i * ringPts;
    const rowB = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const jn = (j + 1) % ringPts;
      indices.push(rowA + j, rowB + j, rowA + jn);
      indices.push(rowA + jn, rowB + j, rowB + jn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addSculptedFaceFeatures(
  headPivot: THREE.Group,
  skinMat: THREE.Material,
  irisHex: string,
  browHex: string,
  pointedEars: boolean
): { browMat: THREE.MeshStandardMaterial } {
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f6f8fc', roughness: 0.2 });
  const irisOuterMat = new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.18 });
  const innerCol = new THREE.Color(irisHex).offsetHSL(0.02, 0.08, 0.22);
  const irisInnerMat = new THREE.MeshBasicMaterial({ color: innerCol });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0c0d14' });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lidMat = actorMat({ color: '#1b1416', roughness: 0.7 }, 0.18, 0.3, 0.08);
  const browMat = actorMat({ color: browHex, roughness: 0.76 }, 0.32, 0.34, 0.12);
  const lipMat = actorMat({ color: '#cc9786', roughness: 0.66 }, 0.22, 0.28, 0.12);

  // Recessed jaw blend (flush inside LatheGeometry head so no protruding chin seam forms)
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), skinMat);
  chin.scale.set(0.95, 0.72, 0.9);
  chin.position.set(0, 0.056, 0.072);
  headPivot.add(chin);

  // Refined nose bridge & tip
  const noseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.236, 0.166),
    new THREE.Vector3(0, 0.194, 0.193),
    new THREE.Vector3(0, 0.16, 0.202)
  ]);
  const nose = new THREE.Mesh(new THREE.TubeGeometry(noseCurve, 8, 0.019, 8, false), skinMat);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinMat);
  noseTip.position.set(0, 0.158, 0.202);
  headPivot.add(nose, noseTip);

  // Subtle warm sculpted lip contour
  const lipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.036, 0.114, 0.152),
    new THREE.Vector3(0, 0.111, 0.165),
    new THREE.Vector3(0.036, 0.114, 0.152)
  ]);
  const lips = new THREE.Mesh(new THREE.TubeGeometry(lipCurve, 8, 0.006, 6, false), lipMat);
  headPivot.add(lips);

  // Almond-contoured expressive eyes with dark upper lash arch, dual-ring iris, dual catchlights & calm brows
  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.068, 0.214, 0.161);
    eyeGroup.rotation.y = side * 0.22;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), scleraMat);
    sclera.scale.set(1.24, 0.72, 0.52);

    const lidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.038 * side, 0.004, 0.008),
      new THREE.Vector3(0, 0.023, 0.018),
      new THREE.Vector3(0.039 * side, 0.003, 0.004)
    ]);
    const lid = new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 10, 0.0055, 6, false), lidMat);

    const irisOuter = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), irisOuterMat);
    irisOuter.scale.set(0.96, 0.96, 0.42);
    irisOuter.position.set(0, -0.001, 0.013);

    const irisInner = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), irisInnerMat);
    irisInner.scale.set(0.95, 0.95, 0.35);
    irisInner.position.set(0, -0.002, 0.0165);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), pupilMat);
    pupil.scale.set(0.9, 0.9, 0.35);
    pupil.position.set(0, 0, 0.0195);

    const catchMain = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 6, 6), catchMat);
    catchMain.position.set(side * 0.007, 0.007, 0.0235);
    const catchSub = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), catchMat);
    catchSub.position.set(-side * 0.006, -0.006, 0.023);

    eyeGroup.add(sclera, lid, irisOuter, irisInner, pupil, catchMain, catchSub);
    headPivot.add(eyeGroup);

    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.027, 0.252, 0.168),
      new THREE.Vector3(side * 0.07, 0.258, 0.168),
      new THREE.Vector3(side * 0.114, 0.253, 0.146)
    ]);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.009, 6, false), browMat);
    headPivot.add(brow);

    if (pointedEars) {
      const earGeo = new THREE.ConeGeometry(0.036, 0.145, 10);
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.205, 0.205, -0.01);
      ear.rotation.z = side * -1.25;
      ear.rotation.y = side * -0.42;
      ear.scale.set(1, 1, 0.52);
      headPivot.add(ear);
    } else {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), skinMat);
      ear.scale.set(0.55, 1.05, 0.78);
      ear.position.set(side * 0.174, 0.202, -0.01);
      headPivot.add(ear);
    }
  }

  return { browMat };
}

function createSculptedHand(mat: THREE.Material): THREE.Group {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), mat);
  palm.scale.set(0.92, 1.05, 0.68);
  hand.add(palm);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.035, 5, 8), mat);
  thumb.position.set(-0.044, -0.01, 0.025);
  thumb.rotation.z = 0.65;
  thumb.rotation.x = 0.45;
  hand.add(thumb);

  for (let f = 0; f < 4; f++) {
    const fx = -0.028 + f * 0.019;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.042, 4, 7), mat);
    finger.position.set(fx, -0.042, 0.022);
    finger.rotation.x = 0.95;
    hand.add(finger);
  }
  return hand;
}

function createCurvedShieldGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.38);
  shape.quadraticCurveTo(0.18, 0.33, 0.27, 0.27);
  shape.bezierCurveTo(0.28, -0.04, 0.17, -0.24, 0, -0.39);
  shape.bezierCurveTo(-0.17, -0.24, -0.28, -0.04, -0.27, 0.27);
  shape.quadraticCurveTo(-0.18, 0.33, 0, 0.38);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelSegments: 4,
    curveSegments: 14,
    steps: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014
  });
  geo.center();

  // Gently bend shield into a convex defensive heater arc
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const curve = -x * x * 0.42 - y * y * 0.1;
    pos.setZ(i, z + curve);
  }
  geo.computeVertexNormals();
  return geo;
}

function createDetailedCapeGeometry(width: number, height: number): {
  geo: THREE.PlaneGeometry;
  basePositions: Float32Array;
} {
  const geo = new THREE.PlaneGeometry(width, height, 16, 20);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const downT = 1 - (y + height / 2) / height;
    const pleat = Math.sin((x / width) * Math.PI * 5) * 0.022 * downT;
    const drape = -downT * downT * 0.19 - Math.cos(x * 3.2) * 0.028 * downT;
    pos.setX(i, x * (1 + downT * 0.34));
    pos.setZ(i, drape + pleat);
  }
  geo.computeVertexNormals();
  return {
    geo,
    basePositions: new Float32Array(pos.array as Float32Array)
  };
}

function createTunicTorsoGeometry(): THREE.LatheGeometry {
  // Athletic tapered chest, narrow cinched waist, flared tunic skirt tassets
  const pts = [
    new THREE.Vector2(0.0, -0.22),
    new THREE.Vector2(0.32, -0.2),
    new THREE.Vector2(0.285, -0.06),
    new THREE.Vector2(0.235, 0.08),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.255, 0.34),
    new THREE.Vector2(0.305, 0.54),
    new THREE.Vector2(0.28, 0.65),
    new THREE.Vector2(0.145, 0.7),
    new THREE.Vector2(0.0, 0.7)
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1.06, 1.0, 0.82);
  geo.computeVertexNormals();
  return geo;
}

function createWingedCrossguardGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.048);
  shape.lineTo(0.065, 0.036);
  shape.quadraticCurveTo(0.16, 0.03, 0.21, 0.095);
  shape.quadraticCurveTo(0.175, 0.005, 0.11, -0.028);
  shape.lineTo(0.045, -0.026);
  shape.lineTo(0, -0.042);
  shape.lineTo(-0.045, -0.026);
  shape.lineTo(-0.11, -0.028);
  shape.quadraticCurveTo(-0.175, 0.005, -0.21, 0.095);
  shape.quadraticCurveTo(-0.16, 0.03, -0.065, 0.036);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelSegments: 2,
    curveSegments: 10,
    bevelSize: 0.008,
    bevelThickness: 0.008
  });
  geo.center();
  return geo;
}

function createSwordBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.96);
  shape.lineTo(0.044, 0.74);
  shape.lineTo(0.056, 0.0);
  shape.lineTo(-0.056, 0.0);
  shape.lineTo(-0.044, 0.74);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.01,
    bevelThickness: 0.009
  });
  geo.translate(0, 0, -0.006);
  geo.computeVertexNormals();
  return geo;
}

export function createArticulatedPlayer(textures: ProceduralTextureLibrary): ArticulatedPlayerRig {
  const root = new THREE.Group();
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');
  const bark = woodMaps(textures, 'bark');

  const steelMat = actorMat({ color: '#c8d2de', metalness: 0.82, roughness: 0.24 }, 0.62, 0.34);
  const darkSteelMat = actorMat({ color: '#535c6b', metalness: 0.76, roughness: 0.32 }, 0.5, 0.38);
  const goldMat = actorMat({ color: '#e8bc52', metalness: 0.8, roughness: 0.25 }, 0.64, 0.3);
  const tunicMat = actorMat(
    {
      color: DEFAULT_CHARACTER_APPEARANCE.tunicColor,
      roughness: 0.78,
      side: THREE.DoubleSide,
      ...fab
    },
    0.58,
    0.4
  );
  const leatherMat = actorMat({ color: '#573620', roughness: 0.8, ...timber }, 0.45, 0.42);
  const capeMat = actorMat(
    {
      color: DEFAULT_CHARACTER_APPEARANCE.capeColor,
      roughness: 0.84,
      side: THREE.DoubleSide,
      ...fab
    },
    0.6,
    0.42
  );
  const skinMat = actorMat(
    { color: DEFAULT_CHARACTER_APPEARANCE.skinColor, roughness: 0.62 },
    0.52,
    0.34
  );
  const hairMat = actorMat({ color: DEFAULT_CHARACTER_APPEARANCE.hairColor, roughness: 0.72 }, 0.5, 0.38, 0.22);
  const bootMat = actorMat({ color: '#3b2416', roughness: 0.76, ...timber }, 0.42, 0.42);
  const woodMat = actorMat({ color: '#7d522f', roughness: 0.78, ...timber }, 0.44, 0.38);
  const gnarlMat = actorMat({ color: '#664329', roughness: 0.86, ...bark }, 0.46, 0.42);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.22
  });

  // Sculpted Legs (hips at y = 0.72)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.72, 0);

    const thighPts = [
      new THREE.Vector2(0.0, -0.34),
      new THREE.Vector2(0.088, -0.32),
      new THREE.Vector2(0.112, -0.14),
      new THREE.Vector2(0.105, 0.0)
    ];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 16), tunicMat);
    const kneeCop = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 10), steelMat);
    kneeCop.scale.set(0.95, 0.92, 1.08);
    kneeCop.position.set(0, -0.33, 0.024);

    const greavePts = [
      new THREE.Vector2(0.072, -0.62),
      new THREE.Vector2(0.084, -0.49),
      new THREE.Vector2(0.096, -0.34)
    ];
    const greave = new THREE.Mesh(new THREE.LatheGeometry(greavePts, 16), bootMat);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 10, 18), leatherMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.38;

    const bootBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 8, 14), bootMat);
    bootBase.rotation.x = Math.PI / 2;
    bootBase.scale.set(1.02, 1.0, 0.86);
    bootBase.position.set(0, -0.66, 0.055);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.032, 0.24), darkSteelMat);
    sole.position.set(0, -0.71, 0.055);

    legPivot.add(thigh, kneeCop, greave, cuff, bootBase, sole);
    return legPivot;
  };
  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  root.add(leftLegPivot, rightLegPivot);

  // Torso Pivot (y = 0.72)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  root.add(torsoPivot);

  const tunic = new THREE.Mesh(createTunicTorsoGeometry(), tunicMat);
  const skirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.302, 0.018, 10, 24), goldMat);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.scale.set(1.04, 0.82, 1);
  skirtHem.position.y = -0.19;

  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 10, 22), goldMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.scale.set(1.06, 0.84, 1);
  collarTrim.position.y = 0.66;

  // Sculpted leather waist belt with ornate ExtrudeGeometry buckle & side pouch
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.032, 12, 24), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.05, 0.84, 1.35);
  belt.position.y = 0.14;

  const buckleShape = new THREE.Shape();
  buckleShape.moveTo(-0.056, 0.048);
  buckleShape.lineTo(0.056, 0.048);
  buckleShape.quadraticCurveTo(0.068, 0, 0.056, -0.048);
  buckleShape.lineTo(-0.056, -0.048);
  buckleShape.quadraticCurveTo(-0.068, 0, -0.056, 0.048);
  const buckleGeo = new THREE.ExtrudeGeometry(buckleShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.008,
    bevelThickness: 0.008
  });
  buckleGeo.center();
  const buckle = new THREE.Mesh(buckleGeo, goldMat);
  buckle.position.set(0, 0.14, 0.232);

  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), leatherMat);
  pouch.scale.set(0.95, 1.15, 0.72);
  pouch.position.set(0.23, 0.07, 0.12);
  const pouchStud = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), goldMat);
  pouchStud.position.set(0.24, 0.095, 0.168);

  // Cross-chest leather baldric strap (back hugged tight so cape never clips it)
  const baldricCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 0.64, 0.135),
    new THREE.Vector3(-0.04, 0.42, 0.26),
    new THREE.Vector3(0.18, 0.16, 0.205),
    new THREE.Vector3(0.21, 0.15, -0.07),
    new THREE.Vector3(0.02, 0.42, -0.195),
    new THREE.Vector3(-0.18, 0.64, -0.125)
  ]);
  const baldric = new THREE.Mesh(new THREE.TubeGeometry(baldricCurve, 28, 0.025, 8, true), leatherMat);
  const chestClasp = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 16), goldMat);
  chestClasp.position.set(-0.03, 0.42, 0.27);
  const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 1), crystalMat);
  chestGem.position.set(-0.03, 0.42, 0.28);

  // Layered armored plackart/cuirass chest accent over dyed surcoat + embossed gold V-neck trim
  const vNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.655, 0.155),
    new THREE.Vector3(-0.075, 0.54, 0.245),
    new THREE.Vector3(0, 0.44, 0.268),
    new THREE.Vector3(0.075, 0.54, 0.245),
    new THREE.Vector3(0.14, 0.655, 0.155)
  ]);
  const vNeckTrim = new THREE.Mesh(new THREE.TubeGeometry(vNeckCurve, 16, 0.015, 8, false), goldMat);

  const plackartPts = [
    new THREE.Vector2(0.0, 0.16),
    new THREE.Vector2(0.215, 0.2),
    new THREE.Vector2(0.258, 0.38),
    new THREE.Vector2(0.278, 0.52),
    new THREE.Vector2(0.18, 0.62)
  ];
  const plackart = new THREE.Mesh(
    new THREE.LatheGeometry(plackartPts, 16, -Math.PI * 0.34, Math.PI * 0.68),
    darkSteelMat
  );
  plackart.scale.set(1.06, 1.0, 0.855);
  plackart.position.z = 0.008;

  const plackartTrimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.225, 0.52, 0.115),
    new THREE.Vector3(-0.165, 0.28, 0.205),
    new THREE.Vector3(0, 0.195, 0.226),
    new THREE.Vector3(0.165, 0.28, 0.205),
    new THREE.Vector3(0.225, 0.52, 0.115)
  ]);
  const plackartTrim = new THREE.Mesh(new THREE.TubeGeometry(plackartTrimCurve, 20, 0.012, 8, false), goldMat);

  // Double-layered articulated steel-and-gold pauldrons
  const buildPauldron = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    const upperDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      darkSteelMat
    );
    upperDome.scale.set(1.08, 0.88, 1.04);
    upperDome.rotation.z = side * -0.42;
    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.02, 10, 22), goldMat);
    upperRim.rotation.x = Math.PI / 2;
    upperRim.rotation.y = side * 0.42;
    upperRim.position.y = -0.006;

    const lowerPlate = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, Math.PI * 0.15, Math.PI * 0.42),
      steelMat
    );
    lowerPlate.scale.set(1.06, 0.85, 1.0);
    lowerPlate.position.set(side * 0.04, -0.075, 0);
    lowerPlate.rotation.z = side * -0.48;
    const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 18), goldMat);
    lowerRim.rotation.x = Math.PI / 2;
    lowerRim.rotation.y = side * 0.48;
    lowerRim.position.set(side * 0.048, -0.088, 0);

    p.add(lowerPlate, lowerRim, upperDome, upperRim);
    p.position.set(side * 0.325, 0.6, 0);
    return p;
  };
  torsoPivot.add(
    tunic,
    skirtHem,
    collarTrim,
    vNeckTrim,
    plackart,
    plackartTrim,
    belt,
    buckle,
    pouch,
    pouchStud,
    baldric,
    chestClasp,
    chestGem,
    buildPauldron(-1),
    buildPauldron(1)
  );

  // Flowing 12x16 Animated Cloth Cape (set clearly behind torso & baldric)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.64, -0.245);
  const { geo: capeGeo, basePositions: capeBasePositions } = createDetailedCapeGeometry(0.62, 0.94);
  const capeMesh = new THREE.Mesh(capeGeo, capeMat);
  capeMesh.position.set(0, -0.45, -0.045);
  capePivot.add(capeMesh);

  // Fixed clasps & chest chain on torsoPivot so walking cape swing doesn't yank them into neck
  const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), goldMat);
  claspL.position.set(-0.185, 0.66, -0.145);
  const claspR = claspL.clone();
  claspR.position.x = 0.185;
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.65, -0.12),
    new THREE.Vector3(-0.16, 0.62, 0.13),
    new THREE.Vector3(0, 0.595, 0.255),
    new THREE.Vector3(0.16, 0.62, 0.13),
    new THREE.Vector3(0.185, 0.65, -0.12)
  ]);
  const capeChain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 20, 0.01, 6, false), goldMat);
  torsoPivot.add(capePivot, claspL, claspR, capeChain);

  // Sculpted Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.095, 0.14, 16), skinMat);
  neck.position.y = 0.03;
  const headMesh = new THREE.Mesh(createSculptedHeadGeometry(20), skinMat);
  headMesh.position.y = 0.02;
  headPivot.add(neck, headMesh);
  const { browMat } = addSculptedFaceFeatures(headPivot, skinMat, '#10b981', '#4d321c', true);

  // Tucked tapered temple side locks kept neatly inside hood opening (|x| <= 0.125)
  for (const side of [-1, 1] as const) {
    const lockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.105, 0.34, 0.115),
      new THREE.Vector3(side * 0.124, 0.24, 0.095),
      new THREE.Vector3(side * 0.12, 0.13, 0.068),
      new THREE.Vector3(side * 0.108, 0.04, 0.055)
    ]);
    const lock = new THREE.Mesh(createTaperedHairLockGeo(lockCurve, 0.048, 0.032, 10), hairMat);
    headPivot.add(lock);
  }

  // Switchable Headgear 1: Twilight Princess Adventurer's Pointed Hood & Draped Cowl
  const hoodGroup = new THREE.Group();
  const hoodLiningMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(DEFAULT_CHARACTER_APPEARANCE.tunicColor).multiplyScalar(0.75),
    emissive: new THREE.Color(DEFAULT_CHARACTER_APPEARANCE.tunicColor).multiplyScalar(0.3),
    roughness: 0.9,
    side: THREE.BackSide
  });
  const hoodPts = [
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.218, 0.16),
    new THREE.Vector2(0.228, 0.28),
    new THREE.Vector2(0.205, 0.37),
    new THREE.Vector2(0.132, 0.44),
    new THREE.Vector2(0.0, 0.468)
  ];
  const hoodShellGeo = new THREE.LatheGeometry(hoodPts, 20, Math.PI * 0.38, Math.PI * 1.24);
  const hoodShell = new THREE.Mesh(hoodShellGeo, tunicMat);
  hoodShell.scale.set(0.96, 1.0, 1.08);
  hoodShell.position.set(0, 0.03, -0.01);

  const hoodLiner = new THREE.Mesh(hoodShellGeo, hoodLiningMat);
  hoodLiner.scale.set(0.93, 0.985, 1.04);
  hoodLiner.position.set(0, 0.03, -0.012);

  // Soft brown fringe/hairline peaking naturally beneath the top arch of the hood
  for (const [fx0, fy0, fz0, fx1, fy1, fz1] of [
    [-0.1, 0.365, 0.115, -0.115, 0.285, 0.15],
    [-0.03, 0.375, 0.125, -0.045, 0.305, 0.162],
    [0.045, 0.375, 0.122, 0.075, 0.3, 0.158],
    [0.1, 0.365, 0.115, 0.115, 0.285, 0.148]
  ]) {
    const fc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx0, fy0, fz0),
      new THREE.Vector3((fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5 + 0.015, (fz0 + fz1) * 0.5 + 0.012),
      new THREE.Vector3(fx1, fy1, fz1)
    ]);
    hoodGroup.add(new THREE.Mesh(new THREE.TubeGeometry(fc, 8, 0.028, 8, false), hairMat));
  }

  const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 12, 22), tunicMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.scale.set(1.06, 0.94, 1.0);
  cowl.position.set(0, 0.032, -0.01);

  // Naturally draped pointed hood tail curving softly along the cape shoulders
  const hoodTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.41, -0.06),
    new THREE.Vector3(0, 0.34, -0.22),
    new THREE.Vector3(0.02, 0.16, -0.29),
    new THREE.Vector3(0.04, -0.02, -0.32)
  ]);
  const hoodTail = new THREE.Mesh(new THREE.TubeGeometry(hoodTailCurve, 18, 0.072, 10, false), tunicMat);
  hoodTail.scale.set(1.06, 0.85, 0.92);
  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.2, 12), tunicMat);
  hoodTip.position.set(0.04, -0.09, -0.34);
  hoodTip.rotation.x = -2.85;

  const hoodTrimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 0.1, 0.105),
    new THREE.Vector3(-0.168, 0.265, 0.135),
    new THREE.Vector3(0, 0.405, 0.14),
    new THREE.Vector3(0.168, 0.265, 0.135),
    new THREE.Vector3(0.155, 0.1, 0.105)
  ]);
  const hoodTrim = new THREE.Mesh(new THREE.TubeGeometry(hoodTrimCurve, 22, 0.014, 8, false), goldMat);
  hoodGroup.add(hoodShell, hoodLiner, cowl, hoodTail, hoodTip, hoodTrim);
  headPivot.add(hoodGroup);

  // Switchable Headgear 2: Sculpted Steel Bascinet / Crest Helm
  const helmGroup = new THREE.Group();
  const helmPts = [
    new THREE.Vector2(0.198, 0.2),
    new THREE.Vector2(0.225, 0.26),
    new THREE.Vector2(0.222, 0.34),
    new THREE.Vector2(0.185, 0.415),
    new THREE.Vector2(0.105, 0.468),
    new THREE.Vector2(0.0, 0.488)
  ];
  const helmDome = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 20), steelMat);
  helmDome.position.set(0, 0.015, -0.012);
  const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 10, 24), goldMat);
  helmBand.rotation.x = Math.PI / 2;
  helmBand.position.set(0, 0.275, -0.006);
  const nasal = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 6, 8), goldMat);
  nasal.position.set(0, 0.22, 0.212);
  const crestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.39, 0.17),
    new THREE.Vector3(0, 0.51, 0.01),
    new THREE.Vector3(0, 0.44, -0.22)
  ]);
  const crest = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 14, 0.026, 8, false), goldMat);
  const plumeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.49, -0.08),
    new THREE.Vector3(0, 0.46, -0.28),
    new THREE.Vector3(0, 0.32, -0.44),
    new THREE.Vector3(0, 0.16, -0.5)
  ]);
  const plume = new THREE.Mesh(new THREE.TubeGeometry(plumeCurve, 16, 0.056, 10, false), capeMat);
  plume.scale.set(0.65, 1.0, 1.0);
  helmGroup.add(helmDome, helmBand, nasal, crest, plume);
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), steelMat);
    cheek.scale.set(0.45, 1.05, 0.88);
    cheek.position.set(side * 0.18, 0.16, 0.02);
    helmGroup.add(cheek);
  }
  headPivot.add(helmGroup);

  // Switchable Headgear 3: 4 Distinct Sculpted Lenticular Blade Hairstyles
  const hairGroup = new THREE.Group();
  const addLocks = (
    parent: THREE.Group,
    specs: Array<{ pts: Array<[number, number, number]>; w: number; t: number }>
  ): void => {
    for (const s of specs) {
      const c = new THREE.CatmullRomCurve3(s.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      parent.add(new THREE.Mesh(createTaperedHairLockGeo(c, s.w, s.t, 10), hairMat));
    }
  };

  // Crown base shared by hairstyles (raised cleanly above brows)
  const makeCrownDome = (thetaLen = Math.PI * 0.46, yPos = 0.278): THREE.Mesh => {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.206, 20, 14, 0, Math.PI * 2, 0, thetaLen),
      hairMat
    );
    dome.position.set(0, yPos, -0.022);
    dome.scale.set(0.98, 1.0, 1.08);
    return dome;
  };

  // Style A: 'swept' (classic parted hero bangs above brows, cheek locks, feathered back)
  const hairSwept = new THREE.Group();
  hairSwept.add(makeCrownDome(Math.PI * 0.46, 0.28));
  const sweptBand = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.013, 10, 24), goldMat);
  sweptBand.rotation.x = Math.PI / 2 - 0.12;
  sweptBand.position.set(0, 0.33, -0.004);
  hairSwept.add(sweptBand);
  addLocks(hairSwept, [
    { pts: [[-0.02, 0.42, 0.09], [-0.075, 0.36, 0.168], [-0.12, 0.28, 0.185]], w: 0.088, t: 0.036 },
    { pts: [[0.01, 0.425, 0.09], [0.068, 0.365, 0.17], [0.118, 0.282, 0.182]], w: 0.088, t: 0.036 },
    { pts: [[-0.12, 0.38, 0.08], [-0.168, 0.28, 0.132], [-0.145, 0.13, 0.112]], w: 0.072, t: 0.032 },
    { pts: [[0.12, 0.38, 0.08], [0.168, 0.28, 0.132], [0.145, 0.13, 0.112]], w: 0.072, t: 0.032 },
    { pts: [[-0.12, 0.39, -0.08], [-0.155, 0.24, -0.19], [-0.12, 0.06, -0.22]], w: 0.095, t: 0.042 },
    { pts: [[0, 0.41, -0.09], [0, 0.24, -0.21], [0, 0.04, -0.245]], w: 0.11, t: 0.046 },
    { pts: [[0.12, 0.39, -0.08], [0.155, 0.24, -0.19], [0.12, 0.06, -0.22]], w: 0.095, t: 0.042 }
  ]);

  // Style B: 'short' (tousled layered warrior crop + tapered sideburns)
  const hairShort = new THREE.Group();
  hairShort.add(makeCrownDome(Math.PI * 0.44, 0.284));
  addLocks(hairShort, [
    { pts: [[-0.08, 0.425, 0.05], [-0.09, 0.395, 0.145], [-0.06, 0.325, 0.186]], w: 0.08, t: 0.038 },
    { pts: [[0, 0.435, 0.055], [0.01, 0.405, 0.15], [0.025, 0.33, 0.188]], w: 0.084, t: 0.038 },
    { pts: [[0.08, 0.425, 0.05], [0.095, 0.39, 0.14], [0.095, 0.315, 0.178]], w: 0.078, t: 0.036 },
    { pts: [[-0.05, 0.425, -0.02], [-0.02, 0.47, -0.1], [0, 0.415, -0.185]], w: 0.095, t: 0.044 },
    { pts: [[0.05, 0.425, -0.02], [0.09, 0.455, -0.09], [0.09, 0.39, -0.175]], w: 0.088, t: 0.042 },
    { pts: [[-0.145, 0.34, 0.04], [-0.165, 0.25, 0.075], [-0.15, 0.17, 0.06]], w: 0.048, t: 0.026 },
    { pts: [[0.145, 0.34, 0.04], [0.165, 0.25, 0.075], [0.15, 0.17, 0.06]], w: 0.048, t: 0.026 },
    { pts: [[-0.09, 0.34, -0.12], [-0.1, 0.22, -0.185], [-0.08, 0.14, -0.175]], w: 0.086, t: 0.038 },
    { pts: [[0.09, 0.34, -0.12], [0.1, 0.22, -0.185], [0.08, 0.14, -0.175]], w: 0.086, t: 0.038 }
  ]);

  // Style C: 'long' (flowing shoulder-length layered locks + gold headband circlet)
  const hairLong = new THREE.Group();
  hairLong.add(makeCrownDome(Math.PI * 0.48, 0.278));
  const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.197, 0.015, 10, 26), goldMat);
  circlet.rotation.x = Math.PI / 2 - 0.1;
  circlet.position.set(0, 0.332, -0.002);
  const circletGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), crystalMat);
  circletGem.position.set(0, 0.342, 0.196);
  hairLong.add(circlet, circletGem);
  addLocks(hairLong, [
    { pts: [[-0.01, 0.42, 0.09], [-0.09, 0.35, 0.16], [-0.165, 0.22, 0.14], [-0.165, 0.02, 0.1]], w: 0.082, t: 0.034 },
    { pts: [[0.01, 0.42, 0.09], [0.09, 0.35, 0.16], [0.165, 0.22, 0.14], [0.165, 0.02, 0.1]], w: 0.082, t: 0.034 },
    { pts: [[-0.14, 0.36, -0.06], [-0.185, 0.18, -0.17], [-0.19, -0.06, -0.21]], w: 0.11, t: 0.044 },
    { pts: [[-0.06, 0.38, -0.11], [-0.08, 0.16, -0.215], [-0.075, -0.1, -0.255]], w: 0.12, t: 0.046 },
    { pts: [[0.06, 0.38, -0.11], [0.08, 0.16, -0.215], [0.075, -0.1, -0.255]], w: 0.12, t: 0.046 },
    { pts: [[0.14, 0.36, -0.06], [0.185, 0.18, -0.17], [0.19, -0.06, -0.21]], w: 0.11, t: 0.044 }
  ]);

  // Style D: 'ponytail' (swept-back crown, framing temple strands, gold hair cuff, flared warrior tail)
  const hairPonytail = new THREE.Group();
  hairPonytail.add(makeCrownDome(Math.PI * 0.46, 0.28));
  const tailCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.018, 10, 18), goldMat);
  tailCuff.position.set(0, 0.295, -0.22);
  tailCuff.rotation.x = 0.25;
  hairPonytail.add(tailCuff);
  addLocks(hairPonytail, [
    { pts: [[-0.08, 0.39, 0.11], [-0.06, 0.43, -0.02], [-0.02, 0.31, -0.21]], w: 0.08, t: 0.034 },
    { pts: [[0.08, 0.39, 0.11], [0.06, 0.43, -0.02], [0.02, 0.31, -0.21]], w: 0.08, t: 0.034 },
    { pts: [[-0.12, 0.37, 0.09], [-0.158, 0.26, 0.132], [-0.135, 0.14, 0.1]], w: 0.056, t: 0.026 },
    { pts: [[0.12, 0.37, 0.09], [0.158, 0.26, 0.132], [0.135, 0.14, 0.1]], w: 0.056, t: 0.026 },
    { pts: [[0, 0.3, -0.22], [0, 0.28, -0.34], [0, 0.12, -0.4], [0, -0.08, -0.38]], w: 0.125, t: 0.058 },
    { pts: [[-0.025, 0.29, -0.22], [-0.08, 0.22, -0.33], [-0.1, 0.04, -0.36]], w: 0.082, t: 0.038 },
    { pts: [[0.025, 0.29, -0.22], [0.08, 0.22, -0.33], [0.1, 0.04, -0.36]], w: 0.082, t: 0.038 }
  ]);

  const hairStyles: Record<HairStyle, THREE.Group> = {
    swept: hairSwept,
    short: hairShort,
    long: hairLong,
    ponytail: hairPonytail
  };
  hairGroup.add(hairSwept, hairShort, hairLong, hairPonytail);
  headPivot.add(hairGroup);
  torsoPivot.add(headPivot);

  // Right Arm + Sculpted Bracer, Hand & Swappable Weapons
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.355, 0.56, 0);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.18, 8, 14), tunicMat);
  rUpper.position.y = -0.13;
  const rElbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkSteelMat);
  rElbow.position.set(0, -0.24, 0.01);
  const bracerPts = [
    new THREE.Vector2(0.056, -0.45),
    new THREE.Vector2(0.066, -0.34),
    new THREE.Vector2(0.078, -0.22)
  ];
  const rBracer = new THREE.Mesh(new THREE.LatheGeometry(bracerPts, 14), leatherMat);
  rBracer.position.set(0, -0.02, 0.02);
  rBracer.rotation.x = -0.42;
  const rTrim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.011, 8, 16), goldMat);
  rTrim.rotation.x = Math.PI / 2 - 0.42;
  rTrim.position.set(0, -0.38, 0.13);
  const rHand = createSculptedHand(skinMat);
  rHand.position.set(0, -0.46, 0.165);
  rightArmPivot.add(rUpper, rElbow, rBracer, rTrim, rHand);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.06, -0.44, 0.18);
  weaponMount.rotation.set(0.68, 0.18, -0.32);
  rightArmPivot.add(weaponMount);

  // 1) Twilight-Inspired Bevel-Edged Longsword
  const swordGroup = new THREE.Group();
  const gripPts = [
    new THREE.Vector2(0.024, -0.14),
    new THREE.Vector2(0.029, -0.08),
    new THREE.Vector2(0.025, -0.02),
    new THREE.Vector2(0.029, 0.04),
    new THREE.Vector2(0.024, 0.09)
  ];
  const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 14), leatherMat);
  const pommelPts = [
    new THREE.Vector2(0.0, -0.22),
    new THREE.Vector2(0.048, -0.18),
    new THREE.Vector2(0.036, -0.14),
    new THREE.Vector2(0.0, -0.13)
  ];
  const pommel = new THREE.Mesh(new THREE.LatheGeometry(pommelPts, 12), goldMat);
  const crossguard = new THREE.Mesh(createWingedCrossguardGeometry(), goldMat);
  crossguard.position.y = 0.1;
  const hiltGem = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), crystalMat);
  hiltGem.scale.set(0.85, 1.15, 0.85);
  hiltGem.position.set(0, 0.105, 0.03);
  const hiltGemBack = hiltGem.clone();
  hiltGemBack.position.z = -0.03;

  const blade = new THREE.Mesh(createSwordBladeGeometry(), steelMat);
  blade.position.y = 0.11;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.032), darkSteelMat);
  fuller.position.y = 0.44;
  swordGroup.add(grip, pommel, crossguard, hiltGem, hiltGemBack, blade, fuller);
  weaponMount.add(swordGroup);

  // 2) Recurve Bow
  const bowGroup = new THREE.Group();
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.52, -0.16),
    new THREE.Vector3(0, -0.34, -0.02),
    new THREE.Vector3(0, -0.18, 0.14),
    new THREE.Vector3(0, 0, 0.19),
    new THREE.Vector3(0, 0.18, 0.14),
    new THREE.Vector3(0, 0.34, -0.02),
    new THREE.Vector3(0, 0.52, -0.16)
  ]);
  const bowLimb = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 26, 0.026, 10, false), woodMat);
  const bowGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 12), leatherMat);
  bowGrip.position.set(0, 0, 0.19);
  const bowTipTop = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 10), goldMat);
  bowTipTop.position.set(0, 0.54, -0.17);
  bowTipTop.rotation.x = -0.8;
  const bowTipBot = bowTipTop.clone();
  bowTipBot.position.y = -0.54;
  bowTipBot.rotation.x = Math.PI + 0.8;
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1.04, 6),
    new THREE.MeshBasicMaterial({ color: '#ece6da' })
  );
  bowString.position.set(0, 0, -0.16);
  const nockedArrow = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.68, 8), woodMat);
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.set(0, 0, 0.14);
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 6), steelMat);
  arrowTip.rotation.x = Math.PI / 2;
  arrowTip.position.set(0, 0, 0.5);
  bowGroup.add(bowLimb, bowGrip, bowTipTop, bowTipBot, bowString, nockedArrow, arrowTip);
  bowGroup.position.set(0.02, 0.06, 0.14);
  bowGroup.visible = false;
  weaponMount.add(bowGroup);

  // 3) Gnarled Runic Crystal Staff
  const staffGroup = new THREE.Group();
  const shaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.4, 0),
    new THREE.Vector3(0.035, 0.1, 0.02),
    new THREE.Vector3(-0.04, 0.62, -0.02),
    new THREE.Vector3(0.03, 1.02, 0.02),
    new THREE.Vector3(0, 1.24, 0)
  ]);
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 22, 0.031, 10, false), gnarlMat);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 10, 18), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.18;
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2;
    const prongCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.045, 1.16, Math.sin(a) * 0.045),
      new THREE.Vector3(Math.cos(a) * 0.14, 1.32, Math.sin(a) * 0.14),
      new THREE.Vector3(Math.cos(a) * 0.075, 1.48, Math.sin(a) * 0.075)
    ]);
    const prong = new THREE.Mesh(new THREE.TubeGeometry(prongCurve, 10, 0.016, 8, false), goldMat);
    staffGroup.add(prong);
  }
  const staffOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1), crystalMat);
  staffOrb.position.y = 1.34;
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.011, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#a5f3fc' })
  );
  halo.position.y = 1.34;
  halo.rotation.x = 0.6;
  staffGroup.add(shaft, collar, staffOrb, halo);
  staffGroup.visible = false;
  weaponMount.add(staffGroup);

  torsoPivot.add(rightArmPivot);

  // Left Arm + Curved Heraldic Shield
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.355, 0.56, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.18, 8, 14), tunicMat);
  lUpper.position.y = -0.13;
  const lElbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkSteelMat);
  lElbow.position.set(0, -0.24, 0.01);
  const lBracer = new THREE.Mesh(new THREE.LatheGeometry(bracerPts, 14), leatherMat);
  lBracer.position.set(0, -0.02, 0.02);
  lBracer.rotation.x = -0.42;
  const lTrim = rTrim.clone();
  const lHand = createSculptedHand(skinMat);
  lHand.position.set(0, -0.46, 0.165);

  const shieldGroup = new THREE.Group();
  const shieldWoodMat = actorMat({ color: '#6b4326', roughness: 0.72, ...timber }, 0.48, 0.36);
  const shieldGeo = createCurvedShieldGeometry();
  const shieldBody = new THREE.Mesh(shieldGeo, shieldWoodMat);
  const shieldRim = new THREE.Mesh(shieldGeo, goldMat);
  shieldRim.scale.set(1.08, 1.07, 0.6);
  shieldRim.position.z = -0.012;

  const emblemShape = new THREE.Shape();
  emblemShape.moveTo(0, 0.18);
  emblemShape.lineTo(0.07, 0.04);
  emblemShape.lineTo(0.15, 0.12);
  emblemShape.lineTo(0.09, -0.06);
  emblemShape.lineTo(0, -0.18);
  emblemShape.lineTo(-0.09, -0.06);
  emblemShape.lineTo(-0.15, 0.12);
  emblemShape.lineTo(-0.07, 0.04);
  emblemShape.closePath();
  const emblemGeo = new THREE.ExtrudeGeometry(emblemShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004
  });
  emblemGeo.center();
  const shieldEmblem = new THREE.Mesh(emblemGeo, goldMat);
  shieldEmblem.position.z = 0.042;
  const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), goldMat);
  shieldBoss.scale.set(1, 1, 0.5);
  shieldBoss.position.z = 0.052;
  for (const [rx, ry] of [
    [-0.19, 0.22],
    [0.19, 0.22],
    [-0.18, -0.05],
    [0.18, -0.05],
    [0, -0.3]
  ]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), steelMat);
    rivet.position.set(rx, ry, 0.025);
    shieldGroup.add(rivet);
  }
  shieldGroup.add(shieldRim, shieldBody, shieldEmblem, shieldBoss);
  shieldGroup.position.set(-0.12, -0.28, 0.17);
  shieldGroup.rotation.y = -0.38;

  leftArmPivot.add(lUpper, lElbow, lBracer, lTrim, lHand, shieldGroup);
  torsoPivot.add(leftArmPivot);

  applyShadowRecursive(root);

  const rig: ArticulatedPlayerRig = {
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
    shieldGroup,
    tunicMat,
    capeMat,
    skinMat,
    hairMat,
    browMat,
    hoodGroup,
    helmGroup,
    hairGroup,
    hairStyles,
    capeMesh,
    capeBasePositions,
    hoodLiningMat
  };
  applyPlayerAppearance(rig, DEFAULT_CHARACTER_APPEARANCE);
  return rig;
}

export function applyPlayerAppearance(
  rig: ArticulatedPlayerRig,
  appearance: CharacterAppearance
): void {
  rig.hoodGroup.visible = appearance.headgear === 'hood';
  rig.helmGroup.visible = appearance.headgear === 'helm';
  rig.hairGroup.visible = appearance.headgear === 'hair';
  (Object.keys(rig.hairStyles) as HairStyle[]).forEach((style) => {
    rig.hairStyles[style].visible = appearance.hairStyle === style;
  });
  rig.tunicMat.color.set(appearance.tunicColor);
  rig.capeMat.color.set(appearance.capeColor);
  rig.skinMat.color.set(appearance.skinColor);
  rig.hairMat.color.set(appearance.hairColor);
  rig.browMat.color.set(appearance.hairColor).multiplyScalar(0.78);
  if (rig.hoodLiningMat) {
    rig.hoodLiningMat.color.set(appearance.tunicColor).multiplyScalar(0.75);
    rig.hoodLiningMat.emissive.set(appearance.tunicColor).multiplyScalar(0.32);
  }
}

export function animatePlayer(rig: ArticulatedPlayerRig, opts: PlayerAnimOptions): void {
  const { time, isWalking, walkPhase, combatStyle, attackPulse, gatherPulse } = opts;

  const isRanged = combatStyle === 'ranged_accurate' || combatStyle === 'longrange';
  const isMagic = combatStyle === 'magic_autocast';
  rig.swordGroup.visible = !isRanged && !isMagic;
  rig.shieldGroup.visible = !isRanged && !isMagic;
  rig.bowGroup.visible = isRanged;
  rig.staffGroup.visible = isMagic;

  // Idle breathing & animated flowing cloth cape ripples
  const breath = Math.sin(time * 2.4);
  rig.torsoPivot.position.y =
    0.72 + (isWalking ? Math.abs(Math.sin(walkPhase)) * 0.055 : breath * 0.016);
  rig.capePivot.rotation.x =
    0.12 + (isWalking ? 0.34 + Math.sin(walkPhase * 2) * 0.07 : Math.sin(time * 1.8) * 0.045);
  rig.headPivot.rotation.y = Math.sin(time * 0.85) * 0.05;

  // Traveling sinusoidal vertex cloth ripples — always outward (-Z) so cape never clips torso/baldric
  const posAttr = rig.capeMesh.geometry.attributes.position as THREE.BufferAttribute;
  const base = rig.capeBasePositions;
  const speedAmp = isWalking ? 0.085 : 0.028;
  const freq = isWalking ? 6.8 : 2.6;
  const height = 0.94;
  for (let i = 0; i < posAttr.count; i++) {
    const i3 = i * 3;
    const bx = base[i3];
    const by = base[i3 + 1];
    const bz = base[i3 + 2];
    const downT = Math.max(0, Math.min(1, 1 - (by + height * 0.5) / height));
    const wave =
      Math.sin(time * freq - downT * 4.4 + bx * 3.1) * speedAmp * downT +
      Math.cos(time * (freq * 0.65) - downT * 3.2 - bx * 2.0) * (speedAmp * 0.45) * downT;
    posAttr.setXYZ(i, bx, by, bz - Math.abs(wave) - (isWalking ? downT * downT * 0.16 : 0.015 * downT));
  }
  posAttr.needsUpdate = true;
  rig.capeMesh.geometry.computeVertexNormals();

  if (isWalking) {
    const stride = Math.sin(walkPhase);
    rig.leftLegPivot.rotation.x = stride * 0.62;
    rig.rightLegPivot.rotation.x = -stride * 0.62;
    rig.leftArmPivot.rotation.x = -stride * 0.48;
    rig.rightArmPivot.rotation.x = stride * 0.42;
    rig.torsoPivot.rotation.x = 0.11;
  } else {
    rig.leftLegPivot.rotation.x *= 0.82;
    rig.rightLegPivot.rotation.x *= 0.82;
    rig.leftArmPivot.rotation.x = breath * 0.028;
    rig.rightArmPivot.rotation.x = -breath * 0.028;
    rig.torsoPivot.rotation.x = 0;
  }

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
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');
  const bark = woodMaps(textures, 'bark');

  const robeMat = actorMat({ color: spec.robe, roughness: 0.8, side: THREE.DoubleSide, ...fab }, 0.56, 0.4);
  const trimMat = actorMat({ color: spec.trim, roughness: 0.52, metalness: 0.22, side: THREE.DoubleSide }, 0.52, 0.36);
  const skinMat = actorMat({ color: '#e2c2a3', roughness: 0.64 }, 0.5, 0.34);
  const darkMat = actorMat({ color: '#2f241d', roughness: 0.84, side: THREE.DoubleSide, ...timber }, 0.42, 0.42);
  const woodMat = actorMat({ color: '#734b2b', roughness: 0.8, ...timber }, 0.44, 0.38);
  const gnarlMat = actorMat({ color: '#5f3f26', roughness: 0.88, ...bark }, 0.44, 0.42);
  const steelMat = actorMat({ color: '#bcc6d4', metalness: 0.8, roughness: 0.26 }, 0.6, 0.34);
  const goldMat = actorMat({ color: '#e5b84c', metalness: 0.8, roughness: 0.28 }, 0.62, 0.32);

  // Contoured LatheGeometry lower robe / skirt
  const skirtPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.365, 0.0),
    new THREE.Vector2(0.33, 0.28),
    new THREE.Vector2(0.28, 0.56),
    new THREE.Vector2(0.24, 0.78)
  ];
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 18), robeMat);
  const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 8, 22), trimMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.position.y = 0.03;
  root.add(skirt, hemTrim);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.76, 0);
  const chestPts = [
    new THREE.Vector2(0.235, 0.0),
    new THREE.Vector2(0.215, 0.14),
    new THREE.Vector2(0.26, 0.34),
    new THREE.Vector2(0.235, 0.46),
    new THREE.Vector2(0.12, 0.52)
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(chestPts, 18), robeMat);
  chest.scale.set(1.04, 1.0, 0.86);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.044, 10, 20), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.45;
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.032, 10, 20), trimMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.04;
  torsoPivot.add(chest, collar, sash);
  root.add(torsoPivot);

  // Sculpted Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.5, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.09, 0.12, 14), skinMat);
  neck.position.y = 0.02;
  const head = new THREE.Mesh(createSculptedHeadGeometry(18), skinMat);
  head.position.y = 0.01;
  headPivot.add(neck, head);
  addSculptedFaceFeatures(
    headPivot,
    skinMat,
    spec.id === 'mirabel' ? '#7c3aed' : spec.id === 'veylan' ? '#0891b2' : '#334155',
    spec.id === 'elara' ? '#5c3b23' : '#3d2c20',
    spec.id === 'veylan' || spec.id === 'mirabel'
  );
  torsoPivot.add(headPivot);

  // Sculpted arms & hands
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.285, 0.4, 0);
    const sleevePts = [
      new THREE.Vector2(0.058, -0.4),
      new THREE.Vector2(0.072, -0.18),
      new THREE.Vector2(0.082, 0.0)
    ];
    const sleeve = new THREE.Mesh(new THREE.LatheGeometry(sleevePts, 14), robeMat);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 8, 16), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.39;
    const hand = createSculptedHand(skinMat);
    hand.position.y = -0.44;
    pivot.add(sleeve, cuff, hand);
    return pivot;
  };
  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  torsoPivot.add(leftArmPivot, rightArmPivot);

  let capePivot: THREE.Group | undefined;
  let floatingProp: THREE.Object3D | undefined;

  if (spec.id === 'aldric') {
    const helmPts = [
      new THREE.Vector2(0.195, 0.22),
      new THREE.Vector2(0.22, 0.3),
      new THREE.Vector2(0.18, 0.42),
      new THREE.Vector2(0.0, 0.48)
    ];
    const helm = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 18), steelMat);
    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.46, 0.1),
      new THREE.Vector3(0, 0.54, -0.06),
      new THREE.Vector3(0, 0.36, -0.34)
    ]);
    const plume = new THREE.Mesh(
      new THREE.TubeGeometry(plumeCurve, 14, 0.052, 8, false),
      actorMat({ color: '#9f2a2a', roughness: 0.72, ...fab })
    );
    headPivot.add(helm, plume);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.45, -0.19);
    const { geo } = createDetailedCapeGeometry(0.56, 0.88);
    const cape = new THREE.Mesh(
      geo,
      actorMat({ color: '#1e3a8a', roughness: 0.82, side: THREE.DoubleSide, ...fab })
    );
    cape.position.y = -0.42;
    capePivot.add(cape);
    torsoPivot.add(capePivot);

    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        goldMat
      );
      pauldron.position.set(side * 0.285, 0.43, 0);
      pauldron.rotation.z = side * -0.42;
      torsoPivot.add(pauldron);
    }

    const halberdShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.08, 12), woodMat);
    halberdShaft.position.set(0.05, 0.25, 0.12);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, 0.16);
    axeShape.quadraticCurveTo(0.24, 0.22, 0.26, 0);
    axeShape.quadraticCurveTo(0.24, -0.22, 0, -0.12);
    axeShape.closePath();
    const axeGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005 });
    axeGeo.center();
    const halberdHead = new THREE.Mesh(axeGeo, steelMat);
    halberdHead.position.set(0.16, 1.06, 0.12);
    const halberdTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.3, 8), steelMat);
    halberdTip.position.set(0.05, 1.38, 0.12);
    rightArmPivot.add(halberdShaft, halberdHead, halberdTip);
  } else if (spec.id === 'torin') {
    const beardMat = actorMat({ color: '#4d3726', roughness: 0.88 }, 0.38, 0.4);
    const beardPts = [
      new THREE.Vector2(0.0, -0.12),
      new THREE.Vector2(0.09, -0.04),
      new THREE.Vector2(0.145, 0.12),
      new THREE.Vector2(0.11, 0.18)
    ];
    const beard = new THREE.Mesh(new THREE.LatheGeometry(beardPts, 14), beardMat);
    beard.scale.set(0.95, 1, 0.65);
    beard.position.set(0, -0.02, 0.11);
    headPivot.add(beard);

    const beardLock = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0.14),
      new THREE.Vector3(0, -0.02, 0.165),
      new THREE.Vector3(0, -0.14, 0.14)
    ]);
    headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(beardLock, 0.09, 0.052, 8), beardMat));

    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.33, 0.86, 14, 1, true, -0.9, 1.8), darkMat);
    apron.position.set(0, 0.54, 0.04);
    const apronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.015, 8, 18), goldMat);
    apronTrim.rotation.x = Math.PI / 2;
    apronTrim.position.y = 0.82;
    root.add(apron, apronTrim);

    const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.82, 12), woodMat);
    hHandle.position.set(0, -0.35, 0.28);
    hHandle.rotation.x = 0.95;
    const hHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 12), steelMat);
    hHead.rotation.z = Math.PI / 2;
    hHead.position.set(0, -0.09, 0.55);
    rightArmPivot.add(hHandle, hHead);
  } else if (spec.id === 'elara') {
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.72, 14, 1, true, -0.85, 1.7), trimMat);
    apron.position.set(0, 0.48, 0.04);
    const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.056, 10, 20), trimMat);
    shawl.rotation.x = Math.PI / 2;
    shawl.position.set(0, 0.42, 0);
    const bodiceTrim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.014, 8, 18), goldMat);
    bodiceTrim.rotation.x = Math.PI / 2;
    bodiceTrim.position.set(0, 0.16, 0.02);
    root.add(apron);
    torsoPivot.add(shawl, bodiceTrim);

    const hairMat = actorMat({ color: '#5d3a22', roughness: 0.76 }, 0.5, 0.38, 0.2);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    hair.position.set(0, 0.28, -0.025);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hairMat);
    bun.position.set(0, 0.3, -0.22);
    const bunPin = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 16), goldMat);
    bunPin.position.set(0, 0.3, -0.18);
    headPivot.add(hair, bun, bunPin);
    for (const side of [-1, 1] as const) {
      const lc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.03, 0.39, 0.11),
        new THREE.Vector3(side * 0.13, 0.3, 0.155),
        new THREE.Vector3(side * 0.155, 0.14, 0.105)
      ]);
      headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(lc, 0.068, 0.03, 10), hairMat));
    }

    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.72, 10), woodMat);
    ladle.position.set(0, -0.32, 0.22);
    ladle.rotation.x = 0.9;
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      steelMat
    );
    bowl.position.set(0, -0.14, 0.5);
    rightArmPivot.add(ladle, bowl);
  } else if (spec.id === 'veylan') {
    const hoodPts = [
      new THREE.Vector2(0.19, 0.14),
      new THREE.Vector2(0.23, 0.28),
      new THREE.Vector2(0.16, 0.44),
      new THREE.Vector2(0.0, 0.52)
    ];
    const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 18), robeMat);
    hood.position.set(0, 0.04, -0.03);
    hood.rotation.x = -0.18;
    headPivot.add(hood);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.45, -0.19);
    const { geo } = createDetailedCapeGeometry(0.54, 0.85);
    const cloak = new THREE.Mesh(geo, robeMat);
    cloak.position.y = -0.4;
    capePivot.add(cloak);
    torsoPivot.add(capePivot);

    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.46, -0.1),
      new THREE.Vector3(0, -0.22, 0.12),
      new THREE.Vector3(0, 0, 0.18),
      new THREE.Vector3(0, 0.22, 0.12),
      new THREE.Vector3(0, 0.46, -0.1)
    ]);
    const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 20, 0.024, 8, false), woodMat);
    bow.position.set(-0.04, -0.32, 0.2);
    bow.rotation.y = 0.25;
    leftArmPivot.add(bow);

    const crystal = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.088, 1),
      new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 1.5 })
    );
    crystal.position.set(0, -0.36, 0.18);
    rightArmPivot.add(crystal);
    floatingProp = crystal;
  } else if (spec.id === 'mirabel') {
    const hatPts = [
      new THREE.Vector2(0.38, 0.34),
      new THREE.Vector2(0.24, 0.36),
      new THREE.Vector2(0.18, 0.46),
      new THREE.Vector2(0.09, 0.72),
      new THREE.Vector2(0.0, 0.86)
    ];
    const hat = new THREE.Mesh(new THREE.LatheGeometry(hatPts, 20), robeMat);
    hat.position.set(0, 0.02, -0.02);
    hat.rotation.x = -0.1;
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 8, 20), goldMat);
    hatBand.rotation.x = Math.PI / 2 - 0.1;
    hatBand.position.set(0, 0.41, 0);
    const mHairMat = actorMat({ color: '#3b2448', roughness: 0.74 }, 0.52, 0.36, 0.2);
    for (const side of [-1, 1] as const) {
      const mc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.13, 0.34, 0.04),
        new THREE.Vector3(side * 0.165, 0.18, 0.05),
        new THREE.Vector3(side * 0.175, -0.02, 0.02)
      ]);
      headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(mc, 0.068, 0.032, 10), mHairMat));
    }
    headPivot.add(hat, hatBand);

    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, -0.6, 0.12),
      new THREE.Vector3(0.07, 0.1, 0.14),
      new THREE.Vector3(0.02, 0.68, 0.1),
      new THREE.Vector3(0.04, 0.92, 0.12)
    ]);
    const staff = new THREE.Mesh(new THREE.TubeGeometry(staffCurve, 18, 0.028, 10, false), gnarlMat);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.108, 1),
      new THREE.MeshStandardMaterial({ color: '#ddd6fe', emissive: '#8b5cf6', emissiveIntensity: 1.7 })
    );
    orb.position.set(0.04, 1.02, 0.12);
    rightArmPivot.add(staff, orb);

    const tome = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.32), trimMat);
    tome.position.set(-0.34, 1.2, 0.34);
    tome.rotation.x = 0.4;
    const tomeClasp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), goldMat);
    tomeClasp.position.set(0.12, 0, 0);
    tome.add(tomeClasp);
    root.add(tome);
    floatingProp = tome;
  } else if (spec.id === 'garrick') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat);
    cap.scale.set(1.06, 0.72, 1.12);
    cap.position.set(0, 0.34, -0.01);
    const featherCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.36, 0.0),
      new THREE.Vector3(0.26, 0.52, -0.06),
      new THREE.Vector3(0.22, 0.62, -0.18)
    ]);
    const feather = new THREE.Mesh(createTaperedHairLockGeo(featherCurve, 0.065, 0.02, 10), goldMat);
    const gHairMat = actorMat({ color: '#453020', roughness: 0.78 });
    for (const side of [-1, 1] as const) {
      const gc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.14, 0.33, 0.04),
        new THREE.Vector3(side * 0.16, 0.22, 0.06),
        new THREE.Vector3(side * 0.145, 0.12, 0.04)
      ]);
      headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(gc, 0.052, 0.026, 8), gHairMat));
    }
    const sashTrim = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.016, 8, 20), goldMat);
    sashTrim.rotation.x = Math.PI / 2 - 0.18;
    sashTrim.position.y = 0.22;
    torsoPivot.add(sashTrim);
    headPivot.add(cap, feather);

    const satchel = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), woodMat);
    satchel.scale.set(1.0, 0.9, 0.62);
    satchel.position.set(-0.22, 0.72, 0.14);
    const coins = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 14), goldMat);
    coins.position.set(-0.22, 0.85, 0.14);
    root.add(satchel, coins);

    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.24, 8, 12), woodMat);
    pack.position.set(0, 0.18, -0.26);
    torsoPivot.add(pack);
  }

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

  const timber = woodMaps(textures, 'timber');
  const fab = fabricMaps(textures);
  const woodMat = actorMat({ color: '#6e4729', roughness: 0.82, ...timber }, 0.44, 0.4);
  const ironMat = actorMat({ color: '#3b3f48', metalness: 0.76, roughness: 0.38 }, 0.5, 0.4);
  const steelMat = actorMat({ color: '#b8c0cc', metalness: 0.82, roughness: 0.25 }, 0.6, 0.34);
  const goldMat = actorMat({ color: '#e5b84c', metalness: 0.78, roughness: 0.28 }, 0.6, 0.32);

  root.add(bodyPivot);

  if (enemyId === 'field_rat') {
    hitRadius = 0.72;
    hitHeight = 0.95;
    barOffsetY = 1.95;
    tagOffsetY = 2.48;
    const furMat = actorMat({ color: '#7a6552', roughness: 0.9 }, 0.46, 0.42);
    const bellyMat = actorMat({ color: '#9c8672', roughness: 0.88 }, 0.4, 0.4);
    const earMat = actorMat({ color: '#cc938e', roughness: 0.78 }, 0.48, 0.36);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });

    const bodyPts = [
      new THREE.Vector2(0.0, -0.46),
      new THREE.Vector2(0.18, -0.4),
      new THREE.Vector2(0.28, -0.18),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.16, 0.34),
      new THREE.Vector2(0.0, 0.38)
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 16), furMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(0.95, 1.0, 0.78);
    torso.position.set(0, 0.28, 0);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bellyMat);
    belly.scale.set(0.92, 0.56, 1.32);
    belly.position.set(0, 0.19, 0);
    bodyPivot.add(torso, belly);

    headPivot.position.set(0, 0.29, 0.36);
    const snoutPts = [
      new THREE.Vector2(0.16, -0.06),
      new THREE.Vector2(0.14, 0.08),
      new THREE.Vector2(0.075, 0.26),
      new THREE.Vector2(0.0, 0.34)
    ];
    const snout = new THREE.Mesh(new THREE.LatheGeometry(snoutPts, 16), furMat);
    snout.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), earMat);
    nose.position.set(0, -0.01, 0.33);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), earMat);
      ear.scale.set(1.0, 1.0, 0.35);
      ear.position.set(side * 0.145, 0.15, -0.03);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), eyeMat);
      eye.position.set(side * 0.095, 0.055, 0.12);
      headPivot.add(ear, eye);
      for (const tilt of [-0.18, 0.18]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.24, 6), bellyMat);
        w.rotation.z = Math.PI / 2 + tilt * side;
        w.position.set(side * 0.13, -0.02 + tilt * 0.08, 0.24);
        headPivot.add(w);
      }
    }
    headPivot.add(snout, nose);
    bodyPivot.add(headPivot);

    for (const [lx, lz] of [
      [-0.17, 0.2],
      [0.17, 0.2],
      [-0.19, -0.26],
      [0.19, -0.26]
    ]) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.18, lz);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 6, 10), furMat);
      limb.position.y = -0.08;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), earMat);
      paw.scale.set(0.9, 0.55, 1.25);
      paw.position.set(0, -0.15, 0.03);
      lp.add(limb, paw);
      bodyPivot.add(lp);
      legs.push(lp);
    }

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.24, -0.45);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.06, -0.24),
      new THREE.Vector3(0.08, -0.02, -0.48),
      new THREE.Vector3(-0.04, 0.05, -0.68)
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.03, 10, false), earMat);
    tailPivot.add(tailMesh);
    bodyPivot.add(tailPivot);
  } else if (enemyId === 'goblin_raider') {
    hitRadius = 0.72;
    hitHeight = 1.45;
    barOffsetY = 2.28;
    tagOffsetY = 2.54;
    const skinMat = actorMat({ color: '#5c7c36', roughness: 0.82 }, 0.54, 0.42);
    const loinMat = actorMat({ color: '#694426', roughness: 0.88, ...fab }, 0.42, 0.42);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    const torsoPts = [
      new THREE.Vector2(0.0, 0.34),
      new THREE.Vector2(0.24, 0.4),
      new THREE.Vector2(0.26, 0.65),
      new THREE.Vector2(0.22, 0.92),
      new THREE.Vector2(0.0, 0.96)
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16), skinMat);
    torso.position.set(0, 0.02, 0.04);
    torso.rotation.x = 0.22;
    const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.24, 14), loinMat);
    loin.position.set(0, 0.42, 0.01);
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.88, 0.14),
      new THREE.Vector3(0.0, 0.68, 0.28),
      new THREE.Vector3(0.22, 0.46, 0.16),
      new THREE.Vector3(0.18, 0.46, -0.18),
      new THREE.Vector3(-0.2, 0.88, -0.14)
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 18, 0.032, 8, true), loinMat);
    bodyPivot.add(torso, loin, strap);

    headPivot.position.set(0, 0.98, 0.16);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 2), skinMat);
    skull.scale.set(1.06, 0.92, 1.05);
    skull.position.y = 0.12;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.25, 10), skinMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.1, 0.25);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 10), skinMat);
      ear.rotation.z = side * (Math.PI / 2.2);
      ear.position.set(side * 0.28, 0.15, -0.02);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), eyeMat);
      eye.position.set(side * 0.085, 0.16, 0.195);
      headPivot.add(ear, eye);
    }
    headPivot.add(skull, nose);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.14, 0.38, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.26, 6, 10), skinMat);
      l.position.y = -0.19;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 0.88, 0.08);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.3, 6, 10), skinMat);
      a.position.y = -0.2;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const clubPts = [
          new THREE.Vector2(0.032, -0.35),
          new THREE.Vector2(0.048, -0.05),
          new THREE.Vector2(0.095, 0.28),
          new THREE.Vector2(0.06, 0.38),
          new THREE.Vector2(0.0, 0.4)
        ];
        const club = new THREE.Mesh(new THREE.LatheGeometry(clubPts, 14), woodMat);
        club.position.set(0, -0.14, 0.26);
        club.rotation.x = 0.9;
        for (const [sx, rot] of [
          [0.09, -Math.PI / 2],
          [-0.09, Math.PI / 2]
        ] as const) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 8), ironMat);
          spike.position.set(sx, -0.02, 0.46);
          spike.rotation.z = rot;
          weaponPivot.add(spike);
        }
        weaponPivot.add(club);
        ap.add(weaponPivot);
      } else {
        const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.055, 18), woodMat);
        buckler.rotation.z = Math.PI / 2;
        buckler.position.set(-0.08, -0.26, 0.14);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), ironMat);
        boss.position.set(-0.115, -0.26, 0.14);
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
    const coatMat = actorMat({ color: '#5c5854', roughness: 0.88 }, 0.5, 0.42);
    const maneMat = actorMat({ color: '#3b3735', roughness: 0.94 }, 0.46, 0.45);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const fangMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });

    const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 2), maneMat);
    chest.scale.set(0.92, 0.94, 1.24);
    chest.position.set(0, 0.62, 0.24);
    const backPts = [
      new THREE.Vector2(0.0, -0.44),
      new THREE.Vector2(0.22, -0.34),
      new THREE.Vector2(0.27, 0.0),
      new THREE.Vector2(0.3, 0.34),
      new THREE.Vector2(0.0, 0.4)
    ];
    const back = new THREE.Mesh(new THREE.LatheGeometry(backPts, 16), coatMat);
    back.rotation.x = Math.PI / 2;
    back.position.set(0, 0.58, -0.22);
    bodyPivot.add(chest, back);

    headPivot.position.set(0, 0.72, 0.62);
    const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 2), coatMat);
    cranium.scale.set(0.96, 0.9, 1.12);
    const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 8, 12), coatMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.04, 0.24);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.24, 8), maneMat);
      ear.position.set(side * 0.14, 0.24, -0.04);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
      eye.position.set(side * 0.105, 0.08, 0.19);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.095, 8), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.068, -0.14, 0.34);
      headPivot.add(ear, eye, fang);
    }
    headPivot.add(cranium, muzzle);
    bodyPivot.add(headPivot);

    for (const [lx, lz] of [
      [-0.2, 0.36],
      [0.2, 0.36],
      [-0.2, -0.44],
      [0.2, -0.44]
    ]) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.5, lz);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.36, 6, 12), coatMat);
      leg.position.y = -0.25;
      lp.add(leg);
      bodyPivot.add(lp);
      legs.push(lp);
    }

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.58, -0.58);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.08, -0.26),
      new THREE.Vector3(0, 0.04, -0.56)
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.078, 10, false), maneMat);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);
  } else if (enemyId === 'skeleton_archer') {
    hitRadius = 0.72;
    hitHeight = 1.82;
    barOffsetY = 2.64;
    tagOffsetY = 2.92;
    const boneMat = actorMat({ color: '#ddd4c1', roughness: 0.72 }, 0.56, 0.38);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.048, 10, 16), boneMat);
    pelvis.rotation.x = Math.PI / 2;
    pelvis.scale.set(1.25, 0.72, 1.1);
    pelvis.position.y = 0.78;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.64, 10), boneMat);
    spine.position.y = 1.08;
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.19 - r * 0.016, 0.022, 8, 18, Math.PI * 1.48),
        boneMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.24;
      rib.position.y = 1.0 + r * 0.1;
      bodyPivot.add(rib);
    }
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.52, 12), woodMat);
    quiver.position.set(-0.14, 1.15, -0.2);
    quiver.rotation.z = 0.35;
    bodyPivot.add(pelvis, spine, quiver);

    headPivot.position.set(0, 1.44, 0);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), boneMat);
    skull.scale.set(0.95, 1.04, 1.02);
    skull.position.y = 0.17;
    const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.08, 6, 10), boneMat);
    jaw.rotation.z = Math.PI / 2;
    jaw.position.set(0, 0.02, 0.06);
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
      eye.position.set(side * 0.072, 0.18, 0.178);
      headPivot.add(eye);
    }
    headPivot.add(skull, jaw);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.12, 0.78, 0);
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.66, 6, 10), boneMat);
      b.position.y = -0.38;
      lp.add(b);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.28, 1.32, 0);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.44, 6, 10), boneMat);
      a.position.y = -0.24;
      ap.add(a);
      if (side === -1) {
        weaponPivot = new THREE.Group();
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.46, -0.08),
          new THREE.Vector3(0, 0, 0.18),
          new THREE.Vector3(0, 0.46, -0.08)
        ]);
        const bow = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.022, 8, false), woodMat);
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
    const coatMat = actorMat({ color: '#3b2b26', roughness: 0.85, side: THREE.DoubleSide, ...fab }, 0.5, 0.42);
    const maskMat = actorMat({ color: '#991b1b', roughness: 0.78, side: THREE.DoubleSide, ...fab }, 0.55, 0.38);
    const skinMat = actorMat({ color: '#d8b498', roughness: 0.68 }, 0.46, 0.36);

    const coatPts = [
      new THREE.Vector2(0.0, 0.42),
      new THREE.Vector2(0.36, 0.42),
      new THREE.Vector2(0.24, 0.78),
      new THREE.Vector2(0.28, 1.24),
      new THREE.Vector2(0.14, 1.38)
    ];
    const coat = new THREE.Mesh(new THREE.LatheGeometry(coatPts, 18), coatMat);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.03, 10, 20), ironMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.74;
    bodyPivot.add(coat, belt);

    headPivot.position.set(0, 1.36, 0);
    const head = new THREE.Mesh(createSculptedHeadGeometry(16), skinMat);
    const hoodPts = [
      new THREE.Vector2(0.2, 0.16),
      new THREE.Vector2(0.24, 0.28),
      new THREE.Vector2(0.16, 0.44),
      new THREE.Vector2(0.0, 0.5)
    ];
    const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 16), coatMat);
    hood.position.set(0, 0.02, -0.04);
    hood.rotation.x = -0.2;
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.16, 14, 1, true, -1.1, 2.2), maskMat);
    mask.position.set(0, 0.12, 0.06);
    headPivot.add(head, hood, mask);
    bodyPivot.add(headPivot);

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.32, -0.18);
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, -0.26, -0.14),
      new THREE.Vector3(-0.04, -0.52, -0.24)
    ]);
    const scarf = new THREE.Mesh(new THREE.TubeGeometry(scarfCurve, 12, 0.048, 8, false), maskMat);
    scarf.scale.set(1.4, 1, 0.45);
    tailPivot.add(scarf);
    bodyPivot.add(tailPivot);

    for (const side of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.13, 0.62, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.44, 6, 12), coatMat);
      l.position.y = -0.31;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 1.24, 0);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.34, 6, 12), coatMat);
      a.position.y = -0.22;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const blade = new THREE.Mesh(createSwordBladeGeometry(), steelMat);
        blade.scale.set(0.85, 0.85, 0.85);
        blade.position.set(0, -0.35, 0.2);
        blade.rotation.x = 1.05;
        weaponPivot.add(blade);
        ap.add(weaponPivot);
      } else {
        const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.38, 8), steelMat);
        dagger.position.set(0, -0.32, 0.2);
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
    const robeMat = actorMat({ color: '#2e1d3e', roughness: 0.84, ...fab }, 0.58, 0.44);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    const orbMat = new THREE.MeshStandardMaterial({
      color: '#d8b4fe',
      emissive: '#9333ea',
      emissiveIntensity: 1.75,
      roughness: 0.18
    });

    const robePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.45, 0.0),
      new THREE.Vector2(0.36, 0.45),
      new THREE.Vector2(0.26, 0.96),
      new THREE.Vector2(0.25, 1.32),
      new THREE.Vector2(0.14, 1.4)
    ];
    const robe = new THREE.Mesh(new THREE.LatheGeometry(robePts, 20), robeMat);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 10, 24), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.22;
    const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.068, 10, 20), goldMat);
    mantle.rotation.x = Math.PI / 2;
    mantle.position.y = 1.24;
    bodyPivot.add(robe, trim, mantle);

    headPivot.position.set(0, 1.38, 0);
    const cowlPts = [
      new THREE.Vector2(0.22, 0.02),
      new THREE.Vector2(0.26, 0.22),
      new THREE.Vector2(0.16, 0.46),
      new THREE.Vector2(0.0, 0.62)
    ];
    const cowl = new THREE.Mesh(new THREE.LatheGeometry(cowlPts, 18), robeMat);
    const shadowFace = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#09060d' })
    );
    shadowFace.position.set(0, 0.16, 0.05);
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
      eye.position.set(side * 0.064, 0.18, 0.185);
      headPivot.add(eye);
    }
    headPivot.add(cowl, shadowFace);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1] as const) {
      const ap = new THREE.Group();
      ap.position.set(side * 0.3, 1.22, 0.06);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.125, 0.48, 12), robeMat);
      sleeve.position.y = -0.2;
      ap.add(sleeve);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const staffCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.05, -0.62, 0.18),
          new THREE.Vector3(0.08, 0.1, 0.2),
          new THREE.Vector3(0.03, 0.68, 0.16),
          new THREE.Vector3(0.05, 0.92, 0.18)
        ]);
        const staff = new THREE.Mesh(new THREE.TubeGeometry(staffCurve, 16, 0.03, 10, false), ironMat);
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.125, 1), orbMat);
        orb.position.set(0.05, 1.02, 0.18);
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
      roughness: 0.2,
      metalness: 0.35,
      transparent: true,
      opacity: 0.9
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });

    const torsoPts = [
      new THREE.Vector2(0.0, 0.56),
      new THREE.Vector2(0.24, 0.82),
      new THREE.Vector2(0.36, 1.12),
      new THREE.Vector2(0.28, 1.38),
      new THREE.Vector2(0.0, 1.48)
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), iceMat);
    torso.scale.set(1.06, 1.0, 0.76);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 2), coreMat);
    core.position.set(0, 1.08, 0.14);
    bodyPivot.add(torso, core);

    tailPivot = new THREE.Group();
    tailPivot.position.y = 0.7;
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.22, 0.05, Math.sin(ang) * 0.16),
        new THREE.Vector3(Math.cos(ang + 0.3) * 0.16, -0.35, Math.sin(ang + 0.3) * 0.14),
        new THREE.Vector3(Math.cos(ang - 0.2) * 0.08, -0.78, Math.sin(ang - 0.2) * 0.08)
      ]);
      const wisp = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.068, 8, false), iceMat);
      tailPivot.add(wisp);
    }
    bodyPivot.add(tailPivot);

    headPivot.position.set(0, 1.56, 0);
    const helm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), iceMat);
    for (let c = 0; c < 6; c++) {
      const ang = (c / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.28, 8), coreMat);
      spike.position.set(Math.cos(ang) * 0.18, 0.24, Math.sin(ang) * 0.18);
      headPivot.add(spike);
    }
    headPivot.add(helm);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1] as const) {
      const ap = new THREE.Group();
      ap.position.set(side * 0.42, 1.24, 0.06);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.44, 6, 10), iceMat);
      arm.position.y = -0.22;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 8), coreMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(0, -0.45, 0.18);
      ap.add(arm, claw);
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'coastal_crab') {
    hitRadius = 0.62;
    hitHeight = 0.72;
    barOffsetY = 1.05;
    tagOffsetY = 1.25;
    const shellMat = actorMat({ color: '#cf5e3d', roughness: 0.44, metalness: 0.08 }, 0.62, 0.35);
    const bellyMat = actorMat({ color: '#e6c39c', roughness: 0.72 }, 0.45, 0.3);
    const clawMat = actorMat({ color: '#a83e26', roughness: 0.38, metalness: 0.1 }, 0.68, 0.38);

    // Armored carapace shell
    const shellGeo = new THREE.SphereGeometry(0.42, 16, 12);
    shellGeo.scale(1.22, 0.56, 0.92);
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.set(0, 0.34, 0);
    bodyPivot.add(shell);

    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.12, 12), bellyMat);
    belly.position.set(0, 0.22, 0.02);
    bodyPivot.add(belly);

    // Dorsal ridges / spikes
    for (const sx of [-0.22, 0, 0.22]) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), clawMat);
      ridge.position.set(sx, 0.56, -0.05);
      bodyPivot.add(ridge);
    }

    // Eye stalks
    const crabEyeMat = new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.22, metalness: 0.15 });
    headPivot.position.set(0, 0.46, 0.32);
    for (const side of [-1, 1] as const) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.16, 6), shellMat);
      stalk.position.set(side * 0.14, 0.06, 0.04);
      stalk.rotation.x = 0.25;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), crabEyeMat);
      eye.position.set(side * 0.14, 0.14, 0.07);
      headPivot.add(stalk, eye);
    }
    bodyPivot.add(headPivot);

    // 6 jointed crab legs
    for (const side of [-1, 1] as const) {
      for (let li = 0; li < 3; li++) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.36, 0.26, -0.18 + li * 0.16);
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.22, 4, 6), shellMat);
        upper.rotation.z = -side * 0.95;
        upper.position.set(side * 0.11, 0.0, 0);
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.24, 4, 6), clawMat);
        lower.rotation.z = -side * 0.25;
        lower.position.set(side * 0.22, -0.14, 0);
        lp.add(upper, lower);
        bodyPivot.add(lp);
        legs.push(lp);
      }
      // Large front pincers
      const ap = new THREE.Group();
      ap.position.set(side * 0.32, 0.34, 0.28);
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 6, 8), shellMat);
      forearm.rotation.x = Math.PI * 0.4;
      forearm.position.set(side * 0.06, 0.02, 0.14);
      const pincerTop = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 8), clawMat);
      pincerTop.rotation.x = Math.PI * 0.52;
      pincerTop.rotation.z = side * 0.2;
      pincerTop.position.set(side * 0.08, 0.08, 0.34);
      const pincerBot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 8), clawMat);
      pincerBot.rotation.x = Math.PI * 0.62;
      pincerBot.position.set(side * 0.08, -0.01, 0.32);
      ap.add(forearm, pincerTop, pincerBot);
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else if (enemyId === 'cove_pirate') {
    hitRadius = 0.52;
    hitHeight = 1.9;
    barOffsetY = 2.15;
    tagOffsetY = 2.38;
    const coatMat = actorMat({ color: '#6b2532', roughness: 0.72, ...fab }, 0.55, 0.36);
    const shirtMat = actorMat({ color: '#e5dac6', roughness: 0.8 }, 0.48, 0.28);
    const sashMat = actorMat({ color: '#c48f2a', roughness: 0.62 }, 0.58, 0.35);
    const skinMat = actorMat({ color: '#c9976f', roughness: 0.66 }, 0.45, 0.28);
    const hatMat = actorMat({ color: '#242024', roughness: 0.74 }, 0.52, 0.35);
    const bootMat = actorMat({ color: '#332419', roughness: 0.78 }, 0.48, 0.32);

    const torsoPts = [
      new THREE.Vector2(0.0, 0.46),
      new THREE.Vector2(0.24, 0.54),
      new THREE.Vector2(0.26, 0.88),
      new THREE.Vector2(0.29, 1.18),
      new THREE.Vector2(0.16, 1.34)
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 14), coatMat);
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.5, 10), shirtMat);
    vest.position.set(0, 1.0, 0.12);
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 8, 16), sashMat);
    sash.rotation.x = Math.PI / 2;
    sash.position.set(0, 0.78, 0);
    bodyPivot.add(torso, vest, sash);

    headPivot.position.set(0, 1.48, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
    // Bandana & Tricorn pirate hat
    const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.205, 0.09, 12), coatMat);
    bandana.position.set(0, 0.07, 0);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.06, 3), hatMat);
    hatBrim.position.set(0, 0.15, 0.01);
    hatBrim.rotation.y = Math.PI;
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 10), hatMat);
    hatCrown.position.set(0, 0.21, 0);
    const eyePatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), hatMat);
    eyePatch.position.set(0.07, 0.02, 0.175);
    const pirateEyeMat = new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.25 });
    const goodEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), pirateEyeMat);
    goodEye.position.set(-0.065, 0.02, 0.178);
    headPivot.add(head, bandana, hatBrim, hatCrown, eyePatch, goodEye);
    bodyPivot.add(headPivot);

    for (const side of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.14, 0.56, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 6, 10), bootMat);
      leg.position.y = -0.25;
      lp.add(leg);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.31, 1.2, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 6, 10), coatMat);
      sleeve.position.y = -0.22;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
      hand.position.y = -0.44;
      ap.add(sleeve, hand);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 8), sashMat);
        guard.position.set(0, -0.42, 0.08);
        guard.rotation.x = Math.PI * 0.35;
        const cutlass = new THREE.Mesh(createSwordBladeGeometry(), steelMat);
        cutlass.scale.set(0.95, 1.05, 1.15);
        cutlass.position.set(0, -0.28, 0.32);
        cutlass.rotation.x = 1.05;
        weaponPivot.add(guard, cutlass);
        ap.add(weaponPivot);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  } else {
    const bodyMat = actorMat({ color: enemyDef.color, roughness: 0.76, ...fab }, 0.52, 0.4);
    const torsoPts = [
      new THREE.Vector2(0.0, 0.44),
      new THREE.Vector2(0.28, 0.56),
      new THREE.Vector2(0.32, 1.1),
      new THREE.Vector2(0.18, 1.32)
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16), bodyMat);
    headPivot.position.set(0, 1.4, 0);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 2), bodyMat);
    headPivot.add(head);
    bodyPivot.add(torso, headPivot);
    for (const side of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.16, 0.5, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.36, 6, 10), bodyMat);
      l.position.y = -0.25;
      lp.add(l);
      bodyPivot.add(lp);
      legs.push(lp);

      const ap = new THREE.Group();
      ap.position.set(side * 0.36, 1.2, 0);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.38, 6, 10), bodyMat);
      a.position.y = -0.26;
      ap.add(a);
      if (side === 1) {
        weaponPivot = new THREE.Group();
        const blade = new THREE.Mesh(createSwordBladeGeometry(), steelMat);
        blade.position.set(0, -0.3, 0.2);
        blade.rotation.x = 0.9;
        weaponPivot.add(blade);
        ap.add(weaponPivot);
      }
      bodyPivot.add(ap);
      arms.push(ap);
    }
  }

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
