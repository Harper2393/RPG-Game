import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getItemDef } from '../engine/items';
import { DEFAULT_CHARACTER_APPEARANCE } from '../engine/state';
import { EnemyDef, EquipmentState, HairStyle } from '../engine/types';
import {
  ArticulatedMonsterRig,
  ArticulatedNpcRig,
  ArticulatedPlayerRig,
  MonsterAnimOptions,
  NpcModelSpec,
  PlayerAnimOptions,
  actorMat,
  addSculptedFaceFeatures,
  animateMonster,
  animateNpc,
  animatePlayer,
  applyPlayerAppearance,
  applyShadowRecursive,
  buildSculptedHairStyles,
  buildStarterKnightHelm,
  cowMaps,
  createArticulatedMonster,
  createDetailedCapeGeometry,
  createSculptedHairStrandGeo,
  createSculptedHand,
  createSculptedHeadGeometry,
  createTaperedHairLockGeo,
  fabricMaps,
  getWeaponAnimKind,
  makeHitCylinder,
  setShadow,
  skullSurfacePoint,
  woodMaps
} from '../renderer/ActorModels';
import { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import { applyTwilightShader, createContactShadowDisc } from '../renderer/TwilightShader';
import {
  buildTieredBowGroup,
  buildTieredStaffGroup,
  createTieredArmorMesh,
  createTieredLegsArmorGroups,
  createTieredShieldMesh,
  createTieredWeaponMesh,
  disposeObject3D,
  resolveGearTier
} from './fantasyTerrain';

export type FantasyCharArchetype =
  | 'player'
  | 'npc'
  | 'cow'
  | 'chicken'
  | 'goblin'
  | 'rat'
  | 'skeleton'
  | 'ent';

interface MonsterAnimParts {
  wings?: THREE.Group[];
  vines?: THREE.Group[];
  jaw?: THREE.Object3D;
  earPivots?: THREE.Group[];
}

function tagPart<T extends THREE.Object3D>(obj: T, part: string): T {
  obj.userData.charPart = part;
  if (!obj.name) obj.name = part;
  return obj;
}

/**
 * Builds a smooth tapered organic tube along a Catmull-Rom curve with per-station
 * elliptical radii (rx, ry). Safe for purely vertical or arbitrary 3D curves.
 */
function createVariableTubeGeo(
  points: THREE.Vector3[],
  radiusAt: (t: number) => { rx: number; ry: number },
  tubularSegs = 16,
  radialSegs = 12,
  capEnds = true
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(1, 0, 0);
  const prevNormal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    if (i === 0) {
      const ref = Math.abs(tangent.dot(worldUp)) > 0.92 ? fallbackUp : worldUp;
      side.crossVectors(tangent, ref).normalize();
      normal.crossVectors(side, tangent).normalize();
      prevNormal.copy(normal);
    } else {
      normal.copy(prevNormal);
      const proj = normal.dot(tangent);
      normal.addScaledVector(tangent, -proj);
      if (normal.lengthSq() < 1e-6) {
        const ref = Math.abs(tangent.dot(worldUp)) > 0.92 ? fallbackUp : worldUp;
        side.crossVectors(tangent, ref).normalize();
        normal.crossVectors(side, tangent).normalize();
      } else {
        normal.normalize();
        side.crossVectors(tangent, normal).normalize();
      }
      prevNormal.copy(normal);
    }

    const { rx, ry } = radiusAt(t);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang) * rx;
      const cy = Math.sin(ang) * ry;
      positions.push(
        p.x + side.x * cx + normal.x * cy,
        p.y + side.y * cx + normal.y * cy,
        p.z + side.z * cx + normal.z * cy
      );
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    const startCenterIdx = positions.length / 3;
    const p0 = curve.getPointAt(0);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startCenterIdx, j, j + 1);
    }

    const endCenterIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    positions.push(p1.x, p1.y, p1.z);
    uvs.push(0.5, 1);
    const lastRow = tubularSegs * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endCenterIdx, lastRow + j + 1, lastRow + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedBeltBuckle(goldMat: THREE.Material, width = 0.06, height = 0.05): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-width, height);
  s.lineTo(width, height);
  s.quadraticCurveTo(width * 1.24, 0, width, -height);
  s.lineTo(-width, -height);
  s.quadraticCurveTo(-width * 1.24, 0, -width, height);

  const hole = new THREE.Path();
  hole.moveTo(-width * 0.56, height * 0.56);
  hole.lineTo(width * 0.56, height * 0.56);
  hole.lineTo(width * 0.56, -height * 0.56);
  hole.lineTo(-width * 0.56, -height * 0.56);
  hole.closePath();
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.007,
    bevelThickness: 0.007
  });
  geo.center();
  return new THREE.Mesh(geo, goldMat);
}

/** Layered fluted shoulder pauldron inspired by Twilight Princess / FFX silhouettes. */
function createLayeredPauldron(
  primaryMat: THREE.Material,
  trimMat: THREE.Material,
  studMat: THREE.Material,
  side: -1 | 1,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  const topCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.145 * scale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    primaryMat
  );
  topCap.scale.set(1.08, 0.72, 1.04);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.14 * scale, 0.014 * scale, 8, 20),
    trimMat
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.012 * scale;
  rim.scale.set(1.08, 1.04, 1);

  // Overlapping secondary lame curving beneath the main cap
  const lame = new THREE.Mesh(
    new THREE.SphereGeometry(0.132 * scale, 14, 8, 0, Math.PI * 2, Math.PI * 0.34, Math.PI * 0.28),
    primaryMat
  );
  lame.position.set(side * 0.03 * scale, -0.055 * scale, 0);
  lame.rotation.z = side * -0.18;
  lame.scale.set(1.04, 0.85, 0.96);

  const lameTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.125 * scale, 0.01 * scale, 8, 18),
    trimMat
  );
  lameTrim.rotation.x = Math.PI / 2;
  lameTrim.position.set(side * 0.035 * scale, -0.088 * scale, 0);
  lameTrim.scale.set(1.02, 0.96, 1);

  const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.018 * scale, 0), studMat);
  stud.position.set(side * 0.05 * scale, 0.058 * scale, 0.1 * scale);

  g.rotation.z = side * -0.44;
  g.add(topCap, rim, lame, lameTrim, stud);
  return tagPart(g, 'pauldron');
}

/** Turned-over cuffed medieval leather boot resting accurately at y = -0.72 relative to leg pivot. */
function createCuffedBoot(
  bootMat: THREE.Material,
  cuffMat: THREE.Material,
  soleMat: THREE.Material,
  trimMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Tapered calf/ankle shaft
  const shaftPts = [
    new THREE.Vector2(0.068, -0.63),
    new THREE.Vector2(0.08, -0.52),
    new THREE.Vector2(0.098, -0.41),
    new THREE.Vector2(0.104, -0.36)
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(shaftPts, 18), bootMat);

  // Turned-over flared boot cuff with folded rim & strap
  const cuffPts = [
    new THREE.Vector2(0.094, -0.43),
    new THREE.Vector2(0.118, -0.405),
    new THREE.Vector2(0.126, -0.345),
    new THREE.Vector2(0.114, -0.325),
    new THREE.Vector2(0.098, -0.33)
  ];
  const cuff = new THREE.Mesh(new THREE.LatheGeometry(cuffPts, 18), cuffMat);

  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.011, 8, 18), trimMat);
  strap.rotation.x = Math.PI / 2;
  strap.position.y = -0.385;

  const sideBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.034), trimMat);
  sideBuckle.position.set(0.118, -0.385, 0.01);

  // Sculpted arched vamp & rounded toe box
  const footPts = [
    new THREE.Vector2(0.0, -0.105),
    new THREE.Vector2(0.068, -0.095),
    new THREE.Vector2(0.08, -0.02),
    new THREE.Vector2(0.072, 0.09),
    new THREE.Vector2(0.048, 0.16),
    new THREE.Vector2(0.0, 0.175)
  ];
  const vampGeo = new THREE.LatheGeometry(footPts, 16);
  vampGeo.rotateX(Math.PI / 2);
  vampGeo.scale(1.04, 0.72, 1.0);
  const vamp = new THREE.Mesh(vampGeo, bootMat);
  vamp.position.set(0, -0.648, 0.048);

  // Distinct heel block + forward sole
  const heel = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.056, 0.095), soleMat);
  heel.position.set(0, -0.692, -0.018);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.028, 0.255), soleMat);
  sole.position.set(0, -0.706, 0.056);

  g.add(shaft, cuff, strap, sideBuckle, vamp, heel, sole);
  return tagPart(g, 'cuffedBoot');
}

/** Tapered humanoid anatomical torso with broad chest taper, cinched waist & flared pelvis. */
function createSculptedTorsoGeo(height = 0.7, flareBottom = 0.285): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, -0.19),
    new THREE.Vector2(flareBottom, -0.17),
    new THREE.Vector2(flareBottom * 0.89, -0.04),
    new THREE.Vector2(0.228, 0.08),
    new THREE.Vector2(0.212, 0.19),
    new THREE.Vector2(0.252, 0.35),
    new THREE.Vector2(0.31, 0.52),
    new THREE.Vector2(0.292, 0.62),
    new THREE.Vector2(0.16, height),
    new THREE.Vector2(0.0, height)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Subtle pectoral lift on front chest & shoulder blade curve on back
    const chestBand = Math.exp(-Math.pow((y - 0.48) / 0.12, 2));
    const pecLift = z > 0 ? chestBand * 0.028 * Math.max(0, 1 - Math.abs(x) / 0.26) : 0;
    const backTuck = z < 0 ? Math.exp(-Math.pow((y - 0.19) / 0.11, 2)) * 0.022 : 0;
    // Slight oval cross-section (wider across shoulders, trimmer front-to-back)
    pos.setXYZ(i, x * 1.07, y, z * 0.81 + pecLift + backTuck);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tapered flared cloth tabard panel (front or back) with beveled trim hem. */
function createTabardPanel(
  clothMat: THREE.Material,
  trimMat: THREE.Material,
  widthTop: number,
  widthBottom: number,
  length: number
): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-widthTop * 0.5, 0);
  s.lineTo(widthTop * 0.5, 0);
  s.lineTo(widthBottom * 0.5, -length * 0.82);
  s.lineTo(0, -length);
  s.lineTo(-widthBottom * 0.5, -length * 0.82);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.02,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.005,
    bevelThickness: 0.004
  });
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.min(1, Math.max(0, -y / length));
    // Gentle outward hip flare & vertical pleat curve
    const flare = t * t * 0.075;
    const cup = -Math.pow(x / (widthBottom * 0.5 + 0.01), 2) * 0.026;
    pos.setZ(i, z + flare + cup);
  }
  geo.computeVertexNormals();
  const panel = new THREE.Mesh(geo, clothMat);

  const hemPts = [
    new THREE.Vector3(-widthBottom * 0.5, -length * 0.82, 0.068),
    new THREE.Vector3(0, -length, 0.088),
    new THREE.Vector3(widthBottom * 0.5, -length * 0.82, 0.068)
  ];
  const hem = new THREE.Mesh(
    createVariableTubeGeo(hemPts, () => ({ rx: 0.012, ry: 0.012 }), 10, 6),
    trimMat
  );

  g.add(panel, hem);
  return tagPart(g, 'tabard');
}

/** Tapered muscular arm segment (upper sleeve + leather bracer cuff + sculpted hand). */
function createSculptedArm(
  side: -1 | 1,
  sleeveMat: THREE.Material,
  cuffMat: THREE.Material,
  elbowMat: THREE.Material,
  trimMat: THREE.Material,
  skinMat: THREE.Material,
  pose: 'open' | 'fist' | 'relaxed' = 'relaxed'
): { pivot: THREE.Group; hand: THREE.Group } {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.355, 0.56, 0);

  // Tapered upper sleeve (deltoid flare -> cinched elbow)
  const upperPts = [
    new THREE.Vector2(0.0, -0.26),
    new THREE.Vector2(0.066, -0.235),
    new THREE.Vector2(0.078, -0.11),
    new THREE.Vector2(0.094, 0.015),
    new THREE.Vector2(0.0, 0.045)
  ];
  const upper = new THREE.Mesh(new THREE.LatheGeometry(upperPts, 16), sleeveMat);
  upper.scale.set(0.95, 1, 1.02);

  // Rolled shoulder seam ring
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.013, 8, 16), trimMat);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = -0.01;

  // Articulated elbow cap
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), elbowMat);
  elbow.position.set(0, -0.24, 0.012);
  elbow.scale.set(0.96, 0.92, 1.08);

  // Tapered forearm gauntlet/bracer sweeping slightly forward
  const bracerPts = [
    new THREE.Vector2(0.052, -0.455),
    new THREE.Vector2(0.065, -0.355),
    new THREE.Vector2(0.078, -0.24),
    new THREE.Vector2(0.072, -0.215)
  ];
  const bracer = new THREE.Mesh(new THREE.LatheGeometry(bracerPts, 16), cuffMat);
  bracer.position.set(0, -0.02, 0.02);
  bracer.rotation.x = -0.42;

  const cuffFlare = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 8, 18), trimMat);
  cuffFlare.rotation.x = Math.PI / 2 - 0.42;
  cuffFlare.position.set(0, -0.382, 0.13);

  const cuffStraps = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.008, 6, 16), trimMat);
  cuffStraps.rotation.x = Math.PI / 2 - 0.42;
  cuffStraps.position.set(0, -0.29, 0.09);

  const hand = createSculptedHand(skinMat, side > 0, pose);
  hand.position.set(0, -0.46, 0.165);

  pivot.add(upper, seam, elbow, bracer, cuffFlare, cuffStraps, hand);
  return { pivot, hand };
}

/**
 * Builds the Phase 3 stylized hero rig inspired by Twilight Princess / FFX.
 * Preserves 100% of ArticulatedPlayerRig sockets, material references, gender
 * proportions, contact shadows, and TwilightShader coverage.
 */
export function createSculptedPlayer(textures: ProceduralTextureLibrary): ArticulatedPlayerRig {
  const root = new THREE.Group();
  root.userData.charArchetype = 'player';
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');

  const darkSteelMat = actorMat({ color: '#4d5665', metalness: 0.36, roughness: 0.8 }, 0.3, 0.34, 0.09);
  const goldMat = actorMat({ color: '#e8bc52', metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
  const tunicMat = actorMat(
    {
      color: DEFAULT_CHARACTER_APPEARANCE.tunicColor,
      roughness: 0.89,
      side: THREE.DoubleSide,
      ...fab
    },
    0.28,
    0.34,
    0.03
  );
  const underShirtMat = actorMat({ color: '#dfd6c4', roughness: 0.9, ...fab }, 0.24, 0.34, 0.02);
  const trouserMat = actorMat({ color: '#cfc5b4', roughness: 0.9, ...fab }, 0.24, 0.34, 0.02);
  const leatherMat = actorMat({ color: '#58351e', roughness: 0.85, ...timber }, 0.26, 0.34, 0.05);
  const cuffLeatherMat = actorMat({ color: '#6b4226', roughness: 0.83, ...timber }, 0.26, 0.34, 0.05);
  const capeMat = actorMat(
    {
      color: DEFAULT_CHARACTER_APPEARANCE.capeColor,
      roughness: 0.91,
      side: THREE.DoubleSide,
      ...fab
    },
    0.28,
    0.34,
    0.03
  );
  const skinMat = actorMat(
    { color: DEFAULT_CHARACTER_APPEARANCE.skinColor, roughness: 0.8 },
    0.26,
    0.3,
    0.03
  );
  const hairMat = actorMat({ color: DEFAULT_CHARACTER_APPEARANCE.hairColor, roughness: 0.84 }, 0.28, 0.32, 0.06);
  const bootMat = actorMat({ color: '#3b2416', roughness: 0.84, ...timber }, 0.24, 0.34, 0.04);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.22
  });

  // Sculpted articulated legs with tapered thighs & turned-over cuffed medieval boots
  const buildLeg = (side: -1 | 1): { pivot: THREE.Group; armorGroup: THREE.Group } => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.72, 0);

    const thighPts = [
      new THREE.Vector2(0.0, -0.35),
      new THREE.Vector2(0.086, -0.33),
      new THREE.Vector2(0.114, -0.15),
      new THREE.Vector2(0.112, 0.0),
      new THREE.Vector2(0.0, 0.025)
    ];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 18), trouserMat);
    thigh.scale.set(0.97, 1, 1.03);

    const boot = createCuffedBoot(bootMat, cuffLeatherMat, darkSteelMat, goldMat);

    const armorGroup = new THREE.Group();
    armorGroup.name = side < 0 ? 'leftLegArmorGroup' : 'rightLegArmorGroup';

    legPivot.add(thigh, boot, armorGroup);
    return { pivot: legPivot, armorGroup };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  const leftLegPivot = leftLeg.pivot;
  const rightLegPivot = rightLeg.pivot;
  const leftLegArmorGroup = leftLeg.armorGroup;
  const rightLegArmorGroup = rightLeg.armorGroup;
  root.add(leftLegPivot, rightLegPivot);

  // Sculpted torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  root.add(torsoPivot);

  const tunic = tagPart(new THREE.Mesh(createSculptedTorsoGeo(0.7, 0.292), tunicMat), 'sculptedTorso');

  // High collared under-tunic & folded collar mantle
  const innerCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.155, 0.1, 16, 1, true),
    underShirtMat
  );
  innerCollar.position.y = 0.675;
  const collarRoll = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.026, 10, 22), tunicMat);
  collarRoll.rotation.x = Math.PI / 2;
  collarRoll.scale.set(1.06, 0.84, 1);
  collarRoll.position.y = 0.655;
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 10, 24), goldMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.scale.set(1.06, 0.84, 1);
  collarTrim.position.y = 0.668;

  // V-neck lacing trim
  const vNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.655, 0.145),
    new THREE.Vector3(-0.072, 0.54, 0.24),
    new THREE.Vector3(0, 0.43, 0.265),
    new THREE.Vector3(0.072, 0.54, 0.24),
    new THREE.Vector3(0.135, 0.655, 0.145)
  ]);
  const vNeckTrim = new THREE.Mesh(new THREE.TubeGeometry(vNeckCurve, 18, 0.014, 8, false), goldMat);

  // Flared front & back split tabard skirt framing the hips
  const tabardFront = createTabardPanel(tunicMat, goldMat, 0.24, 0.34, 0.44);
  tabardFront.position.set(0, 0.12, 0.195);
  const tabardBack = createTabardPanel(tunicMat, goldMat, 0.26, 0.36, 0.46);
  tabardBack.position.set(0, 0.12, -0.195);
  tabardBack.rotation.y = Math.PI;

  const skirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.288, 0.016, 10, 24), goldMat);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.scale.set(1.06, 0.81, 1);
  skirtHem.position.y = -0.165;

  // Layered leather waist belt + ornate brass buckle + hanging sash pouch
  const belt = tagPart(
    new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.032, 12, 26), leatherMat),
    'waistBelt'
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.07, 0.83, 1.38);
  belt.position.y = 0.145;

  const beltUpperTrim = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.008, 6, 26), goldMat);
  beltUpperTrim.rotation.x = Math.PI / 2;
  beltUpperTrim.scale.set(1.07, 0.83, 1);
  beltUpperTrim.position.y = 0.18;

  // Diagonal baldric sword strap across chest (pulled cleanly outside sculpted chest contour)
  const baldricCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.205, 0.625, 0.145),
    new THREE.Vector3(-0.05, 0.415, 0.295),
    new THREE.Vector3(0.175, 0.175, 0.235),
    new THREE.Vector3(0.245, 0.165, 0.0),
    new THREE.Vector3(0.165, 0.365, -0.235),
    new THREE.Vector3(-0.205, 0.625, -0.145)
  ]);
  const baldric = new THREE.Mesh(
    createVariableTubeGeo(baldricCurve.getPoints(12), () => ({ rx: 0.025, ry: 0.011 }), 32, 8, false),
    leatherMat
  );

  const buckle = tagPart(createSculptedBeltBuckle(goldMat, 0.056, 0.046), 'beltBuckle');
  buckle.position.set(0, 0.145, 0.228);

  // Hanging sash strap & leather belt pouch
  const sashStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.24, 0.022),
    cuffLeatherMat
  );
  sashStrap.position.set(-0.16, 0.01, 0.205);
  sashStrap.rotation.z = -0.14;
  sashStrap.rotation.x = -0.18;
  const sashTip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.026), goldMat);
  sashTip.position.set(-0.176, -0.105, 0.222);
  sashTip.rotation.z = -0.14;

  const pouchGroup = tagPart(new THREE.Group(), 'sashPouch');
  const pouchBody = new THREE.Mesh(new THREE.SphereGeometry(0.074, 14, 12), leatherMat);
  pouchBody.scale.set(0.92, 1.18, 0.72);
  const pouchFlap = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
    cuffLeatherMat
  );
  pouchFlap.scale.set(0.96, 0.9, 0.8);
  pouchFlap.position.set(0, 0.022, 0.01);
  pouchFlap.rotation.x = 0.25;
  const pouchStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), goldMat);
  pouchStud.position.set(0, 0.02, 0.056);
  pouchGroup.add(pouchBody, pouchFlap, pouchStud);
  pouchGroup.position.set(0.24, 0.06, 0.11);
  pouchGroup.rotation.y = 0.45;

  // Lightweight tailored adventurer shoulder pauldrons (tucked inside armor pauldrons cleanly)
  const leftPauldron = createLayeredPauldron(leatherMat, goldMat, goldMat, -1, 0.86);
  leftPauldron.position.set(-0.295, 0.57, 0);
  const rightPauldron = createLayeredPauldron(leatherMat, goldMat, goldMat, 1, 0.86);
  rightPauldron.position.set(0.295, 0.57, 0);

  root.userData.genderParts = {
    belt,
    beltUpperTrim,
    leftPauldron,
    rightPauldron,
    tabardFront,
    tabardBack,
    baldric,
    skirtHem,
    pouchGroup
  };

  // Named sockets for dynamic body/legs equipment (remain EMPTY on creation)
  const torsoSocket = new THREE.Group();
  torsoSocket.name = 'torsoSocket';
  const legsSocket = new THREE.Group();
  legsSocket.name = 'legsSocket';

  torsoPivot.add(
    tunic,
    innerCollar,
    collarRoll,
    collarTrim,
    vNeckTrim,
    tabardFront,
    tabardBack,
    skirtHem,
    belt,
    beltUpperTrim,
    baldric,
    buckle,
    sashStrap,
    sashTip,
    pouchGroup,
    leftPauldron,
    rightPauldron,
    torsoSocket,
    legsSocket
  );

  // Cape Pivot & empty capeSocket (no default cape baked in)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.64, -0.24);
  const capeSocket = new THREE.Group();
  capeSocket.name = 'capeSocket';
  capePivot.add(capeSocket);
  torsoPivot.add(capePivot);

  // Sculpted Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0);
  const neck = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.098, -0.02),
        new THREE.Vector2(0.08, 0.04),
        new THREE.Vector2(0.072, 0.1)
      ],
      16
    ),
    skinMat
  );
  const headMesh = tagPart(new THREE.Mesh(createSculptedHeadGeometry(22), skinMat), 'sculptedHead');
  headMesh.position.y = 0.02;
  headPivot.add(neck, headMesh);
  const { browMat, chinMesh, eyeLids } = addSculptedFaceFeatures(headPivot, skinMat, '#10b981', '#4d321c', true);

  // Temple locks framing cheekbones cleanly when wearing Ranger Hood
  const templeLocksGroup = new THREE.Group();
  templeLocksGroup.name = 'templeLocksGroup';
  for (const side of [-1, 1] as const) {
    templeLocksGroup.add(
      new THREE.Mesh(
        createSculptedHairStrandGeo(
          [
            skullSurfacePoint(0.35, side * 0.74, 0.02),
            skullSurfacePoint(0.24, side * 0.9, 0.026),
            skullSurfacePoint(0.13, side * 0.96, 0.02),
            skullSurfacePoint(0.055, side * 0.92, 0.014)
          ],
          { width: 0.054, thickness: 0.032, tubularSegs: 10, radialSegs: 8 }
        ),
        hairMat
      )
    );
  }
  headPivot.add(templeLocksGroup);

  // Switchable Headgear 1: Adventurer's Pointed Hood (Ranger Hood)
  const hoodGroup = new THREE.Group();
  const hoodLiningMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(DEFAULT_CHARACTER_APPEARANCE.tunicColor).multiplyScalar(0.75),
    emissive: new THREE.Color(DEFAULT_CHARACTER_APPEARANCE.tunicColor).multiplyScalar(0.3),
    roughness: 0.92,
    side: THREE.BackSide
  });
  applyTwilightShader(hoodLiningMat, { rimStrength: 0.24, shadowStrength: 0.42, celSpecular: 0.03 });
  const hoodPts = [
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.222, 0.16),
    new THREE.Vector2(0.232, 0.28),
    new THREE.Vector2(0.208, 0.375),
    new THREE.Vector2(0.135, 0.445),
    new THREE.Vector2(0.0, 0.472)
  ];
  const hoodShellGeo = new THREE.LatheGeometry(hoodPts, 22, Math.PI * 0.38, Math.PI * 1.24);
  const hoodShell = new THREE.Mesh(hoodShellGeo, tunicMat);
  hoodShell.scale.set(0.96, 1.0, 1.08);
  hoodShell.position.set(0, 0.03, -0.01);

  const hoodLiner = new THREE.Mesh(hoodShellGeo, hoodLiningMat);
  hoodLiner.scale.set(0.93, 0.985, 1.04);
  hoodLiner.position.set(0, 0.03, -0.012);

  for (const [az0, az1, yEnd] of [
    [-0.44, -0.5, 0.285],
    [-0.18, -0.24, 0.295],
    [0.14, 0.22, 0.292],
    [0.42, 0.48, 0.284]
  ]) {
    hoodGroup.add(
      new THREE.Mesh(
        createSculptedHairStrandGeo(
          [
            skullSurfacePoint(0.385, az0, 0.018),
            skullSurfacePoint(0.34, (az0 + az1) * 0.5, 0.03),
            skullSurfacePoint(yEnd, az1, 0.024)
          ],
          { width: 0.056, thickness: 0.028, tubularSegs: 8, radialSegs: 8 }
        ),
        hairMat
      )
    );
  }

  const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.192, 0.05, 12, 24), tunicMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.scale.set(1.06, 0.94, 1.0);
  cowl.position.set(0, 0.032, -0.01);

  const hoodTailGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, 0.41, -0.06),
      new THREE.Vector3(0, 0.33, -0.22),
      new THREE.Vector3(0.02, 0.14, -0.31),
      new THREE.Vector3(0.04, -0.08, -0.36)
    ],
    (t) => ({ rx: (1 - t * 0.85) * 0.11, ry: (1 - t * 0.85) * 0.085 }),
    18,
    12
  );
  const hoodTail = new THREE.Mesh(hoodTailGeo, tunicMat);

  const hoodTrimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 0.1, 0.105),
    new THREE.Vector3(-0.17, 0.268, 0.135),
    new THREE.Vector3(0, 0.41, 0.14),
    new THREE.Vector3(0.17, 0.268, 0.135),
    new THREE.Vector3(0.155, 0.1, 0.105)
  ]);
  const hoodTrim = new THREE.Mesh(new THREE.TubeGeometry(hoodTrimCurve, 22, 0.014, 8, false), goldMat);
  hoodGroup.add(hoodShell, hoodLiner, cowl, hoodTail, hoodTrim);
  headPivot.add(hoodGroup);

  // Switchable Headgear 2: helmGroup hosting empty headSocket + cosmetic Knight Helm sibling
  const helmGroup = new THREE.Group();
  helmGroup.name = 'helmGroup';
  const headSocket = new THREE.Group();
  headSocket.name = 'headSocket';
  const knightHelmCosmetic = buildStarterKnightHelm(darkSteelMat, goldMat);
  knightHelmCosmetic.visible = false;
  helmGroup.add(headSocket, knightHelmCosmetic);
  helmGroup.visible = false;
  headPivot.add(helmGroup);

  // Switchable Headgear 3: 9 Expressive Sculpted Multi-Layered 3D Hairstyles
  const hairGroup = new THREE.Group();
  const hairStyles: Record<HairStyle, THREE.Group> = buildSculptedHairStyles(
    hairMat,
    goldMat,
    leatherMat,
    crystalMat
  );
  hairGroup.add(...Object.values(hairStyles));
  headPivot.add(hairGroup);
  torsoPivot.add(headPivot);

  // Tapered arms with wrist gauntlets, hands & properly centered equipment sockets
  const rightArm = createSculptedArm(1, tunicMat, cuffLeatherMat, darkSteelMat, goldMat, skinMat, 'relaxed');
  const rightArmPivot = rightArm.pivot;
  const rHand = rightArm.hand;

  // Center weaponMount dead-center inside right hand palm (matches createSculptedArm hand offset)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.46, 0.165);
  weaponMount.rotation.set(0.32, 0, 0);
  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = 'rightHandSocket';
  const swordGroup = new THREE.Group();
  swordGroup.name = 'swordGroup';
  swordGroup.visible = false;
  swordGroup.rotation.set(0.46, 0.08, 0);
  const staffGroup = new THREE.Group();
  staffGroup.name = 'staffGroup';
  staffGroup.visible = false;
  staffGroup.rotation.set(-0.04, 0, 0);
  rightHandSocket.add(swordGroup, staffGroup);
  const handCastCharge = createStaffCastCharge(new THREE.Vector3(0, 0.04, 0.06), '#67e8f9');
  handCastCharge.group.name = 'handCastCharge';
  rightHandSocket.add(handCastCharge.group);
  root.userData.handCastCharge = handCastCharge;
  weaponMount.add(rightHandSocket);
  rightArmPivot.add(weaponMount);
  torsoPivot.add(rightArmPivot);

  const leftArm = createSculptedArm(-1, tunicMat, cuffLeatherMat, darkSteelMat, goldMat, skinMat, 'relaxed');
  const leftArmPivot = leftArm.pivot;
  const lHand = leftArm.hand;

  // Center leftHandSocket inside left hand palm; hosts BOTH off-hand bowGroup and shieldGroup
  const leftHandSocket = new THREE.Group();
  leftHandSocket.name = 'leftHandSocket';
  leftHandSocket.position.set(0, -0.46, 0.165);
  const bowGroup = new THREE.Group();
  bowGroup.name = 'bowGroup';
  bowGroup.visible = false;
  const shieldGroup = new THREE.Group();
  shieldGroup.name = 'shieldGroup';
  shieldGroup.visible = false;
  leftHandSocket.add(bowGroup, shieldGroup);
  leftArmPivot.add(leftHandSocket);
  torsoPivot.add(leftArmPivot);

  const playerContactShadow = createContactShadowDisc(0.58, 0.58, 0.54, false);
  root.add(playerContactShadow);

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
    rightHandSocket,
    leftHandSocket,
    rightHand: rHand,
    leftHand: lHand,
    headSocket,
    torsoSocket,
    legsSocket,
    capeSocket,
    leftLegArmorGroup,
    rightLegArmorGroup,
    templeLocksGroup,
    swordGroup,
    bowGroup,
    staffGroup,
    staffOrb: null,
    nockedArrow: null,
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
    capeMesh: null,
    capeBasePositions: null,
    hoodLiningMat,
    preferredHeadgear: DEFAULT_CHARACTER_APPEARANCE.headgear,
    gender: DEFAULT_CHARACTER_APPEARANCE.gender,
    tunicMesh: tunic,
    chinMesh,
    eyeLids,
    equippedWeaponKind: null,
    equipmentSignatures: {
      weapon: '__init__',
      shield: '__init__',
      head: '__init__',
      body: '__init__',
      legs: '__init__',
      cape: '__init__'
    }
  };
  root.userData.equippedWeaponMeta = {
    itemId: null,
    category: 'unarmed',
    tier: 'none'
  } satisfies EquippedWeaponMeta;
  applyPlayerAppearance(rig, DEFAULT_CHARACTER_APPEARANCE);
  return rig;
}

export type EquippedWeaponCategory =
  | 'sword'
  | 'dagger'
  | 'scimitar'
  | 'axe'
  | 'mace'
  | 'warhammer'
  | 'two_hand'
  | 'bow'
  | 'staff'
  | 'wand'
  | 'unarmed';

export interface EquippedWeaponMeta {
  itemId: string | null;
  category: EquippedWeaponCategory;
  tier: string;
}

export interface SculptedPlayerAnimOptions extends PlayerAnimOptions {
  /** Melee swing variant: 0 = overhead chop, 1 = horizontal slash, 2 = thrust/lunge. */
  swingVariant?: number;
  /** Optional elemental hex tint for the staff tip cast charge VFX. */
  castElementColor?: string;
}

interface BowStringState {
  upper: THREE.Mesh;
  lower: THREE.Mesh;
  span: number;
  backZ: number;
  drawPull: number;
  origString: THREE.Mesh | null;
}

interface StaffCastChargeState {
  group: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  outerRing: THREE.Mesh;
  outerRingMat: THREE.MeshBasicMaterial;
  innerRing: THREE.Mesh;
  innerRingMat: THREE.MeshBasicMaterial;
  sparks: THREE.Group;
}

const DEFAULT_WEAPON_MOUNT_PITCH = 0.32;
const _bowParentQ = new THREE.Quaternion();
const _bowArmQ = new THREE.Quaternion();
const _bowIdentityQ = new THREE.Quaternion();
const _bowTorsoEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _bowArmEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/** Classifies an equipped weapon itemId into a concrete combat grip & animation category. */
export function classifyEquippedWeapon(
  itemId: string | null | undefined,
  attackCategory?: string,
  twoHanded?: boolean
): EquippedWeaponCategory {
  if (!itemId) return 'unarmed';
  const lower = itemId.toLowerCase();
  if (attackCategory === 'ranged' || lower.includes('bow')) return 'bow';
  if (lower.includes('wand')) return 'wand';
  if (attackCategory === 'magic' || lower.includes('staff') || lower.includes('sceptre')) {
    return 'staff';
  }
  if (lower.includes('dagger')) return 'dagger';
  if (lower.includes('scimitar')) return 'scimitar';
  if (lower.includes('warhammer') || lower.includes('maul')) return 'warhammer';
  if (lower.includes('mace')) return 'mace';
  if (lower.includes('axe') || lower.includes('pickaxe') || lower.includes('halberd')) {
    return 'axe';
  }
  if (twoHanded || lower.includes('greatsword') || lower.includes('2h')) {
    return 'two_hand';
  }
  return attackCategory === 'melee' ? 'sword' : 'unarmed';
}

function resolveDefaultStaffChargeColor(itemId: string | null | undefined): string {
  const lower = (itemId ?? '').toLowerCase();
  if (lower.includes('fire') || lower.includes('ember') || lower.includes('eldorian')) return '#fb923c';
  if (lower.includes('water') || lower.includes('ice') || lower.includes('apprentice')) return '#38bdf8';
  if (lower.includes('earth') || lower.includes('nature') || lower.includes('elemental')) return '#a3e635';
  if (lower.includes('wind') || lower.includes('air') || lower.includes('runic')) return '#5eead4';
  return '#67e8f9';
}

/** Replaces the static bowstring cylinder with a 2-segment dynamic V-string that bends during draw. */
function setupDynamicBowString(builtGroup: THREE.Group, itemId: string): BowStringState {
  const isLongbow = itemId.includes('longbow');
  const span = isLongbow ? 0.7 : 0.54;
  const backZ = isLongbow ? -0.19 : -0.16;

  let origString: THREE.Mesh | null = null;
  for (const child of builtGroup.children) {
    if (
      child instanceof THREE.Mesh &&
      child.geometry instanceof THREE.CylinderGeometry &&
      Math.abs(child.position.z - backZ) < 0.03
    ) {
      origString = child;
      break;
    }
  }
  if (origString) {
    origString.visible = false;
  }

  const segGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
  const segMat = new THREE.MeshBasicMaterial({ color: '#f3ede2' });
  segMat.userData.ownedByEquip = true;

  const upper = new THREE.Mesh(segGeo, segMat);
  upper.name = 'bowStringUpper';
  const lower = new THREE.Mesh(segGeo, segMat);
  lower.name = 'bowStringLower';
  builtGroup.add(upper, lower);

  const state: BowStringState = { upper, lower, span, backZ, drawPull: 0, origString };
  applyBowStringGeometry(state, 0);
  return state;
}

const BOW_NOCK_Y = 0.055;

function applyBowStringGeometry(state: BowStringState, drawPull: number): void {
  const pull = Math.max(0, Math.min(0.36, drawPull));
  state.drawPull = pull;
  const { upper, lower, span, backZ } = state;
  const upperSpan = span - BOW_NOCK_Y;
  const lowerSpan = span + BOW_NOCK_Y;
  const upperLen = Math.hypot(upperSpan, pull);
  const lowerLen = Math.hypot(lowerSpan, pull);

  upper.position.set(0, BOW_NOCK_Y + upperSpan * 0.5, backZ - pull * 0.5);
  upper.scale.set(1, upperLen, 1);
  upper.rotation.set(Math.atan2(pull, upperSpan), 0, 0);

  lower.position.set(0, BOW_NOCK_Y - lowerSpan * 0.5, backZ - pull * 0.5);
  lower.scale.set(1, lowerLen, 1);
  lower.rotation.set(-Math.atan2(pull, lowerSpan), 0, 0);
}

/** Updates dynamic bowstring bend & arrow nock pull-back on a sculpted player rig. */
export function updateBowStringDraw(rig: ArticulatedPlayerRig, drawPull: number): void {
  const state = rig.bowGroup.userData.bowString as BowStringState | undefined;
  if (state) {
    applyBowStringGeometry(state, drawPull);
  }
  if (rig.nockedArrow) {
    rig.nockedArrow.position.z = -Math.max(0, Math.min(0.36, drawPull));
  }
}

/** Builds a swirling elemental rune ring & glowing orb charge mounted at the staff crystal tip. */
function createStaffCastCharge(orbPos: THREE.Vector3, hexColor: string): StaffCastChargeState {
  const group = new THREE.Group();
  group.name = 'staffCastCharge';
  group.position.copy(orbPos);
  group.visible = false;

  const tint = new THREE.Color(hexColor);
  const coreMat = new THREE.MeshBasicMaterial({
    color: tint.clone().lerp(new THREE.Color('#ffffff'), 0.45),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  coreMat.userData.ownedByEquip = true;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), coreMat);

  const outerRingMat = new THREE.MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  outerRingMat.userData.ownedByEquip = true;
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 8, 28), outerRingMat);
  outerRing.rotation.x = Math.PI * 0.5;

  const innerRingMat = new THREE.MeshBasicMaterial({
    color: tint.clone().lerp(new THREE.Color('#fef9c3'), 0.35),
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  innerRingMat.userData.ownedByEquip = true;
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.012, 8, 24), innerRingMat);
  innerRing.rotation.set(Math.PI * 0.33, 0.35, 0);

  const sparks = new THREE.Group();
  const sparkGeo = new THREE.OctahedronGeometry(0.032, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const sp = new THREE.Mesh(sparkGeo, outerRingMat);
    sp.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
    sparks.add(sp);
  }

  group.add(core, outerRing, innerRing, sparks);
  return { group, core, coreMat, outerRing, outerRingMat, innerRing, innerRingMat, sparks };
}

/**
 * Enhanced hero animation delegating breathing/walk/cape ripples to animatePlayer,
 * then layering Twilight Princess / FFX combat stances, 3-variant melee swings with
 * shield brace or 2H cross-grip, true off-hand bow-draw with dynamic bowstring bend,
 * and dramatic skyward staff charge -> lunge release.
 */
export function animateSculptedPlayer(
  rig: ArticulatedPlayerRig,
  opts: SculptedPlayerAnimOptions
): void {
  animatePlayer(rig, opts);
  const { time, isWalking, attackPulse, gatherPulse, combatStyle } = opts;
  const breath = Math.sin(time * 2.4);
  const torsoScaleX = rig.tunicMesh.scale.x;
  const isFemale = torsoScaleX < 0.95;
  const chestExp = isWalking ? 0.014 * Math.sin(opts.walkPhase * 2) : breath * 0.018;
  rig.tunicMesh.scale.set(torsoScaleX, 1 + chestExp * 0.65, 1 + chestExp);

  // Sync belt, pauldrons, tabards, skirt hem, pouch, and baldric cleanly to Male/Female silhouette
  const gp = rig.root.userData.genderParts as
    | {
        belt: THREE.Mesh;
        beltUpperTrim: THREE.Mesh;
        leftPauldron: THREE.Group;
        rightPauldron: THREE.Group;
        tabardFront: THREE.Group;
        tabardBack: THREE.Group;
        baldric: THREE.Mesh;
        skirtHem: THREE.Mesh;
        pouchGroup: THREE.Group;
      }
    | undefined;
  if (gp) {
    const waistW = isFemale ? 0.88 : 1.07;
    const shoulderX = isFemale ? 0.252 : 0.295;
    gp.belt.scale.set(waistW, 0.83, 1.38);
    gp.beltUpperTrim.scale.set(waistW, 0.83, 1);
    gp.skirtHem.scale.set(isFemale ? 0.95 : 1.06, 0.81, 1);
    gp.leftPauldron.position.x = -shoulderX;
    gp.rightPauldron.position.x = shoulderX;
    gp.leftPauldron.scale.setScalar(isFemale ? 0.82 : 1.0);
    gp.rightPauldron.scale.setScalar(isFemale ? 0.82 : 1.0);
    gp.tabardFront.scale.x = isFemale ? 0.86 : 1.0;
    gp.tabardBack.scale.x = isFemale ? 0.86 : 1.0;
    gp.baldric.scale.set(isFemale ? 0.88 : 1.0, 1, 1);
    gp.pouchGroup.position.x = isFemale ? 0.2 : 0.24;
  }

  const fallbackKind =
    combatStyle === 'ranged_accurate' || combatStyle === 'longrange'
      ? 'bow'
      : combatStyle === 'magic_autocast'
        ? 'staff'
        : 'melee';
  const weaponKind = opts.equippedWeaponKind ?? rig.equippedWeaponKind ?? fallbackKind;
  const meta = rig.root.userData.equippedWeaponMeta as EquippedWeaponMeta | undefined;
  const category: EquippedWeaponCategory =
    meta?.category ??
    (weaponKind === 'bow'
      ? 'bow'
      : weaponKind === 'staff'
        ? 'staff'
        : weaponKind === 'melee'
          ? 'sword'
          : 'unarmed');
  const hasShield = rig.shieldGroup.visible && rig.shieldGroup.children.length > 0;
  const isTwoHanded =
    category === 'two_hand' ||
    category === 'warhammer' ||
    (category === 'axe' && !hasShield);

  // Reset per-frame auxiliary rotations so transitions never drift or stick
  rig.rightArmPivot.rotation.order = 'YXZ';
  rig.leftArmPivot.rotation.order = 'YXZ';
  rig.rightArmPivot.rotation.y = 0;
  rig.leftArmPivot.rotation.y = 0;
  rig.leftArmPivot.rotation.z = 0.08;
  rig.torsoPivot.rotation.z = 0;
  rig.headPivot.rotation.z = 0;
  rig.weaponMount.rotation.set(DEFAULT_WEAPON_MOUNT_PITCH, 0, 0);
  rig.leftHandSocket.rotation.set(0, 0, 0);
  rig.shieldGroup.rotation.set(0, 0, 0);
  rig.bowGroup.rotation.set(0, 0, 0);

  const castCharge = rig.staffGroup.userData.castCharge as StaffCastChargeState | undefined;
  const handCastCharge = rig.root.userData.handCastCharge as StaffCastChargeState | undefined;
  if (opts.castElementColor) {
    const tint = new THREE.Color(opts.castElementColor);
    for (const chargeVfx of [castCharge, handCastCharge]) {
      if (!chargeVfx) continue;
      chargeVfx.outerRingMat.color.copy(tint);
      chargeVfx.coreMat.color.copy(tint).lerp(new THREE.Color('#ffffff'), 0.45);
      chargeVfx.innerRingMat.color.copy(tint).lerp(new THREE.Color('#fef9c3'), 0.35);
    }
  }

  rig.headPivot.rotation.x = isWalking
    ? -0.05 + Math.sin(opts.walkPhase * 2) * 0.025
    : breath * 0.022;

  if (attackPulse > 0.01) {
    // Chronological progress: 0.0 (start/windup) -> 1.0 (end/recovery)
    const p = Math.max(0, Math.min(1, 1 - attackPulse));

    if (weaponKind === 'bow') {
      // Slowed ~0.95s archery cycle:
      // 0.00 -> 0.58 smooth draw (~0.55s), 0.58 -> 0.72 aim hold,
      // 0.72 -> 0.80 release & recoil, 0.80 -> 1.00 recovery & re-nock.
      const stanceEnv = smoothstep(0.0, 0.18, p) * (1 - smoothstep(0.82, 1.0, p));
      const drawHold =
        p < 0.58
          ? smoothstep(0.04, 0.58, p)
          : p < 0.72
            ? 1
            : 1 - smoothstep(0.72, 0.79, p);
      const releaseRecoil =
        p >= 0.72
          ? smoothstep(0.72, 0.78, p) * (1 - smoothstep(0.8, 0.98, p))
          : 0;

      rig.torsoPivot.rotation.y = 0.88 * stanceEnv;
      rig.torsoPivot.rotation.x = 0.02 * stanceEnv;
      rig.headPivot.rotation.y = -0.84 * stanceEnv;
      rig.headPivot.rotation.x = -0.02 * stanceEnv;

      // Archer leg stagger
      rig.leftLegPivot.rotation.x = -0.22 * stanceEnv;
      rig.rightLegPivot.rotation.x = 0.2 * stanceEnv;

      // Left bow arm extended straight downrange (+Z in character space)
      rig.leftArmPivot.rotation.set(-1.22 * stanceEnv, -0.78 * stanceEnv, 0.06);
      // Exact counter-rotation keeps the vertical bow upright and pointed straight +Z
      _bowTorsoEuler.set(
        rig.torsoPivot.rotation.x,
        rig.torsoPivot.rotation.y,
        rig.torsoPivot.rotation.z
      );
      _bowArmEuler.set(
        rig.leftArmPivot.rotation.x,
        rig.leftArmPivot.rotation.y,
        rig.leftArmPivot.rotation.z
      );
      _bowParentQ
        .setFromEuler(_bowTorsoEuler)
        .multiply(_bowArmQ.setFromEuler(_bowArmEuler))
        .invert();
      rig.leftHandSocket.quaternion.copy(_bowIdentityQ).slerp(_bowParentQ, stanceEnv);

      // Right drawing hand tracks smoothly straight behind the arrow nock to cheek, then recoils
      const isLongbow = Boolean(meta?.itemId?.includes('longbow'));
      const peakDraw = isLongbow ? 0.24 : 0.22;
      if (p < 0.72) {
        rig.rightArmPivot.rotation.set(
          THREE.MathUtils.lerp(-1.12, -1.2, drawHold) * stanceEnv,
          THREE.MathUtils.lerp(-1.08, -0.92, drawHold) * stanceEnv,
          THREE.MathUtils.lerp(-0.22, -0.8, drawHold) * stanceEnv
        );
      } else {
        rig.rightArmPivot.rotation.set(
          -1.2 * stanceEnv - 0.14 * releaseRecoil,
          -0.92 * stanceEnv + 0.18 * releaseRecoil,
          -0.8 * stanceEnv + 0.28 * releaseRecoil
        );
      }

      const drawPull = drawHold * peakDraw;
      updateBowStringDraw(rig, drawPull);
      if (rig.nockedArrow) {
        // Snap arrow loose on release (0.72..0.88), then re-nock during recovery
        rig.nockedArrow.visible = p < 0.72 || p >= 0.88;
      }
      if (castCharge) castCharge.group.visible = false;
      if (handCastCharge) handCastCharge.group.visible = false;
    } else if (weaponKind === 'staff') {
      // Dramatic caster cast: skyward windup with swirling rune charge -> forward lunge hurl
      const charge = p < 0.48 ? smoothstep(0.0, 0.42, p) : 1 - smoothstep(0.48, 0.62, p);
      const sweep = smoothstep(0.46, 0.68, p);
      const recover = 1 - smoothstep(0.76, 1.0, p);
      const lunge = smoothstep(0.46, 0.64, p) * recover;

      // Skyward raise -> forward sweep hurl
      rig.rightArmPivot.rotation.set(
        THREE.MathUtils.lerp(-0.18, -2.35, p < 0.48 ? charge : 1) + sweep * 1.55 * recover,
        -0.22 * lunge,
        THREE.MathUtils.lerp(-0.14, -0.26, p < 0.48 ? charge : recover)
      );
      rig.weaponMount.rotation.x = DEFAULT_WEAPON_MOUNT_PITCH - 0.24 * charge + 0.42 * lunge;

      // Arch back during charge, lunge forward during release
      rig.torsoPivot.rotation.x = -0.18 * charge + 0.24 * lunge;
      rig.torsoPivot.rotation.y = 0.32 * charge - 0.38 * lunge;
      rig.torsoPivot.position.y -= 0.06 * lunge;
      rig.headPivot.rotation.y = -0.24 * charge + 0.3 * lunge;

      // Wide planted caster stance
      rig.leftLegPivot.rotation.x = -0.22 * charge - 0.3 * lunge;
      rig.rightLegPivot.rotation.x = 0.24 * charge + 0.28 * lunge;

      // Off-hand sweeps upward gathering mana, then draws back on hurl
      rig.leftArmPivot.rotation.set(
        -1.15 * charge + 0.35 * lunge,
        0.16 * charge,
        0.42 * charge + 0.28 * lunge
      );

      if (rig.staffOrb && rig.staffGroup.visible) {
        const orbBoost = p < 0.56 ? 0.85 * Math.max(charge, lunge) : 0.4 * recover;
        rig.staffOrb.scale.setScalar(1 + orbBoost);
      }

      const activeCharge = rig.staffGroup.visible ? castCharge : handCastCharge;
      const inactiveCharge = rig.staffGroup.visible ? handCastCharge : castCharge;
      if (inactiveCharge) inactiveCharge.group.visible = false;
      if (activeCharge) {
        const chargeAlpha =
          p < 0.56 ? smoothstep(0.02, 0.26, p) : 1 - smoothstep(0.56, 0.82, p);
        activeCharge.group.visible = chargeAlpha > 0.02;
        const flare = p >= 0.46 && p <= 0.6 ? 1 + smoothstep(0.46, 0.52, p) * 0.45 : 1;
        activeCharge.group.scale.setScalar(Math.max(0.15, (0.3 + chargeAlpha * 1.05) * flare));
        activeCharge.coreMat.opacity = 0.88 * chargeAlpha;
        activeCharge.outerRingMat.opacity = 0.85 * chargeAlpha;
        activeCharge.innerRingMat.opacity = 0.78 * chargeAlpha;
        activeCharge.outerRing.rotation.z = time * 5.2 + p * 8.5;
        activeCharge.innerRing.rotation.y = -time * 6.4 - p * 10.2;
        activeCharge.sparks.rotation.y = time * 4.8 + p * 6.0;
        activeCharge.core.rotation.set(time * 3.0, time * 4.2, 0);
      }
      updateBowStringDraw(rig, 0);
    } else if (weaponKind === 'unarmed') {
      // Crisp forward martial punch jab
      const snap = smoothstep(0.18, 0.45, p) * (1 - smoothstep(0.65, 1.0, p));
      rig.rightArmPivot.rotation.set(-1.5 * snap, -0.15 * snap, -0.1 * snap);
      rig.leftArmPivot.rotation.set(-0.62 * snap, 0.18 * snap, 0.14);
      rig.torsoPivot.rotation.y = -0.36 * snap;
      rig.headPivot.rotation.y = 0.28 * snap;
      if (castCharge) castCharge.group.visible = false;
      if (handCastCharge) handCastCharge.group.visible = false;
      updateBowStringDraw(rig, 0);
    } else {
      // Multi-phase melee swing cycling 0=overhead chop, 1=horizontal slash, 2=thrust/lunge
      const variant = ((Math.floor(opts.swingVariant ?? 0) % 3) + 3) % 3;
      const wind = smoothstep(0.0, 0.25, p) * (1 - smoothstep(0.25, 0.38, p));
      const snap = smoothstep(0.24, 0.5, p);
      const recover = 1 - smoothstep(0.62, 1.0, p);
      const env = p < 0.62 ? 1 : recover;

      if (variant === 0) {
        // Variant 0: Overhead Chop — high anticipation raise -> heavy downward cleave
        const rx =
          THREE.MathUtils.lerp(-2.48, -0.32, snap) * env +
          -0.2 * (1 - env);
        const ry = THREE.MathUtils.lerp(0.14, -0.16, snap) * env;
        const rz = THREE.MathUtils.lerp(-0.24, -0.04, snap) * env - 0.12 * (1 - env);
        rig.rightArmPivot.rotation.set(rx, ry, rz);
        rig.weaponMount.rotation.x = DEFAULT_WEAPON_MOUNT_PITCH + 0.18 * snap * env;
        rig.torsoPivot.rotation.x =
          (-0.16 * wind + 0.26 * snap) * env;
        rig.torsoPivot.rotation.y =
          (0.28 * wind - 0.24 * snap) * env;
        rig.torsoPivot.position.y -= 0.065 * snap * env;
        rig.leftLegPivot.rotation.x = -0.22 * snap * env;
        rig.rightLegPivot.rotation.x = 0.2 * snap * env;
      } else if (variant === 1) {
        // Variant 1: Horizontal Slash — wide side coil -> explosive cross-body sweep
        const rx = THREE.MathUtils.lerp(-1.26, -1.16, snap) * env - 0.18 * (1 - env);
        const ry = THREE.MathUtils.lerp(0.82, -0.84, snap) * env;
        const rz = THREE.MathUtils.lerp(-0.92, 0.32, snap) * env - 0.12 * (1 - env);
        rig.rightArmPivot.rotation.set(rx, ry, rz);
        rig.weaponMount.rotation.x = DEFAULT_WEAPON_MOUNT_PITCH + 0.12 * env;
        rig.torsoPivot.rotation.y = THREE.MathUtils.lerp(0.58, -0.62, snap) * env;
        rig.torsoPivot.rotation.x = 0.14 * snap * env;
        rig.torsoPivot.position.y -= 0.04 * snap * env;
        rig.leftLegPivot.rotation.x = -0.18 * snap * env;
        rig.rightLegPivot.rotation.x = 0.18 * snap * env;
      } else {
        // Variant 2: Thrust / Lunge — deep ribs coil -> forward piercing lunge & twist
        const rx = THREE.MathUtils.lerp(-0.56, -1.52, snap) * env - 0.18 * (1 - env);
        const ry = THREE.MathUtils.lerp(0.28, -0.14, snap) * env;
        const rz = THREE.MathUtils.lerp(-0.18, -0.06, snap) * env - 0.12 * (1 - env);
        rig.rightArmPivot.rotation.set(rx, ry, rz);
        rig.weaponMount.rotation.x =
          DEFAULT_WEAPON_MOUNT_PITCH + THREE.MathUtils.lerp(0.32, 0.85, snap) * env;
        rig.torsoPivot.rotation.y = THREE.MathUtils.lerp(0.66, -0.58, snap) * env;
        rig.torsoPivot.rotation.x = (-0.08 * wind + 0.3 * snap) * env;
        rig.torsoPivot.position.y -= 0.085 * snap * env;
        rig.leftLegPivot.rotation.x = -0.36 * snap * env;
        rig.rightLegPivot.rotation.x = 0.32 * snap * env;
      }

      // Counter-rotate head so eyes stay locked onto target through torso twist
      rig.headPivot.rotation.y = -rig.torsoPivot.rotation.y * 0.72;

      // Off-hand shield brace & recoil OR two-handed cross-grip follow-through
      if (hasShield) {
        const braceRecoil = snap * env * 0.24;
        rig.leftArmPivot.rotation.set(
          -0.58 - 0.16 * env + braceRecoil,
          0.26,
          0.2 + braceRecoil * 0.45
        );
        rig.shieldGroup.rotation.y = 0.42;
      } else if (isTwoHanded) {
        rig.leftArmPivot.rotation.set(
          rig.rightArmPivot.rotation.x * 0.84 - 0.18 * env,
          -0.46 * env + rig.rightArmPivot.rotation.y * 0.25,
          0.46 * env
        );
      } else {
        rig.leftArmPivot.rotation.set(-0.34 - 0.22 * snap * env, 0.1, 0.18);
      }

      if (castCharge) castCharge.group.visible = false;
      if (handCastCharge) handCastCharge.group.visible = false;
      updateBowStringDraw(rig, 0);
    }
  } else if (gatherPulse > 0.01) {
    if (castCharge) castCharge.group.visible = false;
    if (handCastCharge) handCastCharge.group.visible = false;
    updateBowStringDraw(rig, 0);
  } else {
    // Combat-ready idle / walk stances tailored per equipped weapon category
    updateBowStringDraw(rig, 0);
    if (rig.nockedArrow) rig.nockedArrow.visible = true;
    if (castCharge) castCharge.group.visible = false;
    if (handCastCharge) handCastCharge.group.visible = false;

    if (weaponKind === 'bow') {
      const walkSwing = isWalking ? Math.sin(opts.walkPhase) * 0.16 : 0;
      rig.leftArmPivot.rotation.set(-0.42 - walkSwing, 0.08, 0.16);
      rig.leftHandSocket.rotation.set(0.42, 0, 0);
      rig.rightArmPivot.rotation.set(-0.14 + walkSwing * 0.8, 0, -0.14);
    } else if (weaponKind === 'staff') {
      const walkSway = isWalking ? Math.sin(opts.walkPhase) * 0.12 : 0;
      rig.rightArmPivot.rotation.set(-0.26 + breath * 0.03 + walkSway, 0, 0.12);
      rig.leftArmPivot.rotation.set(-0.12 - walkSway, 0, -0.08);
    } else if (weaponKind === 'melee') {
      const walkSway = isWalking ? Math.sin(opts.walkPhase) * 0.22 : 0;
      rig.rightArmPivot.rotation.set(-0.18 + breath * 0.025 + walkSway, 0, -0.16);
      if (hasShield) {
        rig.leftArmPivot.rotation.set(-0.34 - walkSway * 0.45, 0.18, 0.18);
        rig.shieldGroup.rotation.y = 0.32;
      } else if (isTwoHanded) {
        rig.leftArmPivot.rotation.set(-0.48 - walkSway * 0.35, -0.44, 0.42);
      }
    }
  }
}

/**
 * Builds stylized fantasy NPC rigs with tailored robes/tunics/tabards, layered
 * shoulder mantles/pauldrons, waist belts & buckles, cuffed boots, and expressive heads.
 */
export function createSculptedNpc(
  spec: NpcModelSpec,
  textures: ProceduralTextureLibrary
): ArticulatedNpcRig {
  const root = new THREE.Group();
  root.userData.charArchetype = 'npc';
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');
  const bark = woodMaps(textures, 'bark');

  const hash = spec.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 0);
  const robeMat = actorMat({ color: spec.robe, roughness: 0.89, side: THREE.DoubleSide, ...fab }, 0.28, 0.34, 0.03);
  const trimMat = actorMat({ color: spec.trim, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide }, 0.28, 0.32, 0.07);
  const skinMat = actorMat({ color: hash % 5 === 0 ? '#d2ab88' : '#e4c4a6', roughness: 0.8 }, 0.26, 0.3, 0.03);
  const darkMat = actorMat({ color: '#2f241d', roughness: 0.86, side: THREE.DoubleSide, ...timber }, 0.24, 0.34, 0.04);
  const woodMat = actorMat({ color: '#734b2b', roughness: 0.86, ...timber }, 0.24, 0.34, 0.04);
  const gnarlMat = actorMat({ color: '#5f3f26', roughness: 0.9, ...bark }, 0.24, 0.36, 0.03);
  const steelMat = actorMat({ color: '#bcc6d4', metalness: 0.36, roughness: 0.79 }, 0.3, 0.32, 0.09);
  const goldMat = actorMat({ color: '#e5b84c', metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);

  // Subtle cuffed boots peeking cleanly beneath robe hem
  for (const side of [-1, 1] as const) {
    const boot = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.075, 0.0),
          new THREE.Vector2(0.088, 0.08),
          new THREE.Vector2(0.072, 0.2)
        ],
        12
      ),
      darkMat
    );
    boot.scale.set(0.95, 1, 1.35);
    boot.position.set(side * 0.13, 0, 0.05);
    root.add(tagPart(boot, 'npcBoot'));
  }

  // Contoured pleated lower robe skirt
  const skirtPts = [
    new THREE.Vector2(0.0, 0.04),
    new THREE.Vector2(0.365, 0.04),
    new THREE.Vector2(0.34, 0.26),
    new THREE.Vector2(0.285, 0.56),
    new THREE.Vector2(0.245, 0.79)
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPts, 24);
  const sPos = skirtGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const t = Math.max(0, 1 - y / 0.76);
    const pleat = 1 + Math.sin(Math.atan2(z, x) * 8) * 0.032 * t;
    sPos.setXYZ(i, x * pleat * 1.04, y, z * pleat * 0.9);
  }
  skirtGeo.computeVertexNormals();
  const skirt = tagPart(new THREE.Mesh(skirtGeo, robeMat), 'npcRobe');
  const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 8, 26), trimMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.scale.set(1.04, 0.9, 1);
  hemTrim.position.y = 0.065;
  root.add(skirt, hemTrim);

  // Sculpted torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.76, 0);
  const chest = tagPart(new THREE.Mesh(createSculptedTorsoGeo(0.54, 0.24), robeMat), 'npcTorso');
  chest.scale.set(0.95, 0.78, 1.0);
  chest.position.y = 0.12;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.04, 10, 22), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.06, 0.88, 1);
  collar.position.y = 0.46;

  // Waist belt + sculpted buckle + hanging sash tabard
  const belt = tagPart(new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.03, 10, 22), darkMat), 'waistBelt');
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.05, 0.86, 1.25);
  belt.position.y = 0.06;
  const buckle = createSculptedBeltBuckle(goldMat, 0.046, 0.038);
  buckle.position.set(0, 0.06, 0.22);
  const tabard = createTabardPanel(trimMat, goldMat, 0.17, 0.24, 0.46);
  tabard.position.set(0, 0.04, 0.205);

  torsoPivot.add(chest, collar, belt, buckle, tabard);
  root.add(torsoPivot);

  // Sculpted shoulder mantle/pauldrons tailored to NPC
  for (const side of [-1, 1] as const) {
    const pMat = spec.id === 'aldric' || spec.id === 'selene' ? goldMat : robeMat;
    const pTrim = spec.id === 'aldric' ? steelMat : trimMat;
    const pauldron = createLayeredPauldron(pMat, pTrim, goldMat, side, spec.id === 'aldric' ? 1.0 : 0.82);
    pauldron.position.set(side * 0.275, 0.43, 0);
    torsoPivot.add(pauldron);
  }

  // Sculpted Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.52, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.09, 0.12, 14), skinMat);
  neck.position.y = 0.02;
  const head = tagPart(new THREE.Mesh(createSculptedHeadGeometry(20), skinMat), 'sculptedHead');
  head.position.y = 0.01;
  headPivot.add(neck, head);
  addSculptedFaceFeatures(
    headPivot,
    skinMat,
    spec.id === 'mirabel' ? '#7c3aed' : spec.id === 'veylan' ? '#0891b2' : spec.id === 'selene' ? '#0284c7' : '#334155',
    spec.id === 'elara' ? '#5c3b23' : '#3d2c20',
    spec.id === 'veylan' || spec.id === 'mirabel'
  );
  torsoPivot.add(headPivot);

  // Tapered articulated sleeves with turned-over cuffs & hands
  const buildArm = (side: -1 | 1): THREE.Group => {
    const { pivot } = createSculptedArm(side, robeMat, robeMat, darkMat, trimMat, skinMat, 'open');
    pivot.position.set(side * 0.285, 0.42, 0);
    pivot.scale.setScalar(0.9);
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
      new THREE.Vector2(0.222, 0.3),
      new THREE.Vector2(0.18, 0.425),
      new THREE.Vector2(0.0, 0.49)
    ];
    const helm = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 20), steelMat);
    const plume = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0, 0.46, 0.1),
          new THREE.Vector3(0, 0.56, -0.06),
          new THREE.Vector3(0, 0.35, -0.35)
        ],
        (t) => ({ rx: (1 - t * 0.65) * 0.056, ry: (1 - t * 0.5) * 0.08 }),
        14,
        10
      ),
      actorMat({ color: '#9f2a2a', roughness: 0.88, ...fab }, 0.26, 0.34, 0.03)
    );
    headPivot.add(helm, plume);

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.45, -0.19);
    const { geo } = createDetailedCapeGeometry(0.58, 0.9);
    const cape = new THREE.Mesh(geo, actorMat({ color: '#1e3a8a', roughness: 0.9, side: THREE.DoubleSide, ...fab }, 0.28, 0.34, 0.03));
    cape.position.y = -0.43;
    capePivot.add(cape);
    torsoPivot.add(capePivot);

    const halberdShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 2.1, 12), woodMat);
    halberdShaft.position.set(0.05, 0.25, 0.14);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, 0.16);
    axeShape.quadraticCurveTo(0.25, 0.22, 0.27, 0);
    axeShape.quadraticCurveTo(0.25, -0.22, 0, -0.12);
    axeShape.closePath();
    const axeGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006 });
    axeGeo.center();
    const halberdHead = new THREE.Mesh(axeGeo, steelMat);
    halberdHead.position.set(0.16, 1.06, 0.14);
    const halberdTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.32, 8), steelMat);
    halberdTip.position.set(0.05, 1.4, 0.14);
    rightArmPivot.add(halberdShaft, halberdHead, halberdTip);
  } else if (spec.id === 'torin') {
    const beardMat = actorMat({ color: '#4d3726', roughness: 0.9 }, 0.24, 0.34, 0.04);
    const beardLock = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.11, 0.135),
      new THREE.Vector3(0, -0.02, 0.175),
      new THREE.Vector3(0, -0.17, 0.145)
    ]);
    const beard = new THREE.Mesh(createTaperedHairLockGeo(beardLock, 0.24, 0.12, 10), beardMat);
    headPivot.add(beard);
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.86, 14, 1, true, -0.95, 1.9), darkMat);
    apron.position.set(0, 0.54, 0.045);
    root.add(apron);
    const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.84, 12), woodMat);
    hHandle.position.set(0, -0.35, 0.28);
    hHandle.rotation.x = 0.95;
    const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.18), steelMat);
    hHead.position.set(0, -0.09, 0.55);
    rightArmPivot.add(hHandle, hHead);
  } else if (spec.id === 'elara') {
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.33, 0.72, 14, 1, true, -0.85, 1.7), trimMat);
    apron.position.set(0, 0.48, 0.045);
    // Flat draped shoulder shawl/capelet instead of bulky torus ring
    const shawlPts = [
      new THREE.Vector2(0.15, 0.5),
      new THREE.Vector2(0.22, 0.47),
      new THREE.Vector2(0.285, 0.4),
      new THREE.Vector2(0.31, 0.34)
    ];
    const shawlGeo = new THREE.LatheGeometry(shawlPts, 20);
    shawlGeo.scale(1.06, 1.0, 0.88);
    const shawl = new THREE.Mesh(shawlGeo, trimMat);
    const shawlEdge = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.011, 8, 24), goldMat);
    shawlEdge.rotation.x = Math.PI / 2;
    shawlEdge.scale.set(1.06, 0.88, 1);
    shawlEdge.position.y = 0.34;
    root.add(apron);
    torsoPivot.add(shawl, shawlEdge);

    // Properly seated hair dome covering crown & forehead with soft framing locks
    const hairMat = actorMat({ color: '#5d3a22', roughness: 0.84 }, 0.28, 0.32, 0.05);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    hair.scale.set(1.0, 1.02, 1.08);
    hair.position.set(0, 0.24, -0.012);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), hairMat);
    bun.position.set(0, 0.27, -0.215);
    const bunPin = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 16), goldMat);
    bunPin.position.set(0, 0.27, -0.175);
    headPivot.add(hair, bun, bunPin);
    for (const side of [-1, 1] as const) {
      const bang = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.015, 0.415, 0.115),
        new THREE.Vector3(side * 0.105, 0.345, 0.165),
        new THREE.Vector3(side * 0.15, 0.23, 0.135)
      ]);
      headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(bang, 0.082, 0.032, 10), hairMat));
      const sideLock = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.145, 0.33, 0.075),
        new THREE.Vector3(side * 0.168, 0.2, 0.095),
        new THREE.Vector3(side * 0.15, 0.075, 0.065)
      ]);
      headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(sideLock, 0.062, 0.028, 10), hairMat));
    }

    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.74, 10), woodMat);
    ladle.position.set(0, -0.32, 0.22);
    ladle.rotation.x = 0.9;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), steelMat);
    bowl.position.set(0, -0.14, 0.52);
    rightArmPivot.add(ladle, bowl);
  } else if (spec.id === 'veylan') {
    const hood = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.19, 0.14),
          new THREE.Vector2(0.235, 0.28),
          new THREE.Vector2(0.16, 0.44),
          new THREE.Vector2(0.0, 0.52)
        ],
        18
      ),
      robeMat
    );
    hood.position.set(0, 0.04, -0.03);
    hood.rotation.x = -0.18;
    headPivot.add(hood);
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.45, -0.19);
    const { geo } = createDetailedCapeGeometry(0.56, 0.88);
    const cloak = new THREE.Mesh(geo, robeMat);
    cloak.position.y = -0.41;
    capePivot.add(cloak);
    torsoPivot.add(capePivot);
    const crystal = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.088, 1),
      new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 1.5 })
    );
    crystal.position.set(0, -0.36, 0.22);
    rightArmPivot.add(crystal);
    floatingProp = crystal;
  } else if (spec.id === 'mirabel') {
    const hat = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.4, 0.34),
          new THREE.Vector2(0.24, 0.36),
          new THREE.Vector2(0.18, 0.48),
          new THREE.Vector2(0.08, 0.74),
          new THREE.Vector2(0.0, 0.9)
        ],
        22
      ),
      robeMat
    );
    hat.position.set(0, 0.02, -0.02);
    hat.rotation.x = -0.1;
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.02, 8, 22), goldMat);
    hatBand.rotation.x = Math.PI / 2 - 0.1;
    hatBand.position.set(0, 0.41, 0);
    headPivot.add(hat, hatBand);
    const staff = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0.04, -0.6, 0.14),
          new THREE.Vector3(0.07, 0.1, 0.15),
          new THREE.Vector3(0.02, 0.68, 0.12),
          new THREE.Vector3(0.04, 0.96, 0.14)
        ],
        (t) => ({ rx: 0.024 + t * 0.012, ry: 0.024 + t * 0.012 }),
        18,
        10
      ),
      gnarlMat
    );
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.11, 1),
      new THREE.MeshStandardMaterial({ color: '#ddd6fe', emissive: '#8b5cf6', emissiveIntensity: 1.7 })
    );
    orb.position.set(0.04, 1.06, 0.14);
    rightArmPivot.add(staff, orb);
    const tome = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.32), trimMat);
    tome.position.set(-0.34, 1.24, 0.36);
    tome.rotation.x = 0.4;
    root.add(tome);
    floatingProp = tome;
  } else if (spec.id === 'selene') {
    // Harbormaster tricorne hat + navy shoulder cape
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 3), darkMat);
    brim.position.set(0, 0.36, 0);
    brim.rotation.y = Math.PI / 6;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), robeMat);
    crown.position.set(0, 0.33, 0);
    const goldEdge = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.013, 8, 20), goldMat);
    goldEdge.rotation.x = Math.PI / 2;
    goldEdge.position.y = 0.365;
    headPivot.add(brim, crown, goldEdge);
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.44, -0.19);
    const { geo } = createDetailedCapeGeometry(0.54, 0.78);
    const cloak = new THREE.Mesh(geo, robeMat);
    cloak.position.y = -0.38;
    capePivot.add(cloak);
    torsoPivot.add(capePivot);
  } else if (spec.id === 'garrick') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat);
    cap.scale.set(1.06, 0.72, 1.12);
    cap.position.set(0, 0.34, -0.01);
    const feather = new THREE.Mesh(
      createTaperedHairLockGeo(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.36, 0.0),
          new THREE.Vector3(0.26, 0.54, -0.06),
          new THREE.Vector3(0.22, 0.64, -0.18)
        ]),
        0.072,
        0.022,
        10
      ),
      goldMat
    );
    headPivot.add(cap, feather);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.2), woodMat);
    pack.position.set(0, 0.2, -0.26);
    torsoPivot.add(pack);
  } else {
    // Varied sculpted hair / cap / hood for Dawnport & ambient townsfolk
    const hairPalette = ['#4a2e1a', '#6e4926', '#26201c', '#8a5a30', '#5a4d42'];
    const hMat = actorMat({ color: hairPalette[Math.abs(hash) % hairPalette.length], roughness: 0.85 }, 0.26, 0.32, 0.05);
    const style = Math.abs(hash) % 3;
    if (style === 0) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), trimMat);
      cap.position.set(0, 0.29, -0.015);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 20), darkMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.set(0, 0.31, 0);
      headPivot.add(cap, brim);
    } else if (style === 1) {
      const hood = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.185, 0.14),
            new THREE.Vector2(0.225, 0.28),
            new THREE.Vector2(0.15, 0.43),
            new THREE.Vector2(0.0, 0.48)
          ],
          16
        ),
        robeMat
      );
      hood.position.set(0, 0.04, -0.03);
      hood.rotation.x = -0.16;
      headPivot.add(hood);
    } else {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), hMat);
      crown.position.set(0, 0.28, -0.02);
      headPivot.add(crown);
      for (const side of [-1, 1] as const) {
        const lock = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.12, 0.37, 0.08),
          new THREE.Vector3(side * 0.16, 0.25, 0.1),
          new THREE.Vector3(side * 0.15, 0.12, 0.06)
        ]);
        headPivot.add(new THREE.Mesh(createTaperedHairLockGeo(lock, 0.064, 0.03, 10), hMat));
      }
    }
  }

  const npcContactShadow = createContactShadowDisc(0.56, 0.56, 0.52, false);
  root.add(npcContactShadow);
  root.add(makeHitCylinder(0.62, 1.85));
  applyShadowRecursive(root);

  return {
    id: spec.id,
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    capePivot,
    floatingProp,
    phaseOffset: (Math.abs(hash) % 17) * 0.37
  };
}

export function animateSculptedNpc(rig: ArticulatedNpcRig, time: number): void {
  animateNpc(rig, time);
  const t = time + rig.phaseOffset;
  rig.headPivot.rotation.z = Math.sin(t * 0.55) * 0.035;
}

/**
 * Builds the curved-back anatomical Dairy Cow with procedural white-and-black hide,
 * brisket, udder, muzzle/nostrils, floppy ears, curved horns, hooved jointed legs,
 * and curved tufted tail.
 */
function buildSculptedCow(
  bodyPivot: THREE.Group,
  headPivot: THREE.Group,
  legs: THREE.Group[],
  textures: ProceduralTextureLibrary
): { tailPivot: THREE.Group; animParts: MonsterAnimParts } {
  const hideMat = actorMat({ color: '#f9f6f0', roughness: 0.88, ...cowMaps(textures, 'cow') }, 0.28, 0.34, 0.04);
  const spotMat = actorMat({ color: '#1b1817', roughness: 0.92 }, 0.22, 0.36, 0.03);
  const muzzleMat = actorMat({ color: '#dfb2a6', roughness: 0.84, ...cowMaps(textures, 'cowAccent') }, 0.24, 0.32, 0.04);
  const nostrilMat = actorMat({ color: '#2b1b18', roughness: 0.82 }, 0.18, 0.32, 0.02);
  const hornMat = actorMat({ color: '#e5d6b5', roughness: 0.78 }, 0.28, 0.3, 0.06);
  const hoofMat = actorMat({ color: '#2a221d', roughness: 0.84 }, 0.2, 0.34, 0.03);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Curved-back anatomical barrel torso (withers hump, swayback dip, deep chest brisket, rounded rump)
  const barrelCurve = [
    new THREE.Vector3(0, 0.96, -0.68), // rump
    new THREE.Vector3(0, 0.91, -0.28), // lumbar dip
    new THREE.Vector3(0, 0.97, 0.16),  // thoracic ribcage
    new THREE.Vector3(0, 1.04, 0.46),  // prominent withers/shoulders
    new THREE.Vector3(0, 1.01, 0.68)   // front brisket base
  ];
  const barrelRadiusAt = (t: number): { rx: number; ry: number } => {
    // Elliptical cross-section: deeper vertically at chest, plump barrel ribs in middle
    const rx = 0.24 + Math.sin(t * Math.PI) * 0.17 - Math.pow(t - 0.55, 2) * 0.08;
    const ry = 0.25 + Math.sin(t * Math.PI) * 0.16 + (t > 0.55 ? 0.045 : 0);
    return { rx: Math.max(0.16, rx), ry: Math.max(0.18, ry) };
  };
  const barrelGeo = createVariableTubeGeo(barrelCurve, barrelRadiusAt, 24, 20);
  const barrel = tagPart(new THREE.Mesh(barrelGeo, hideMat), 'cowTorso');
  bodyPivot.add(barrel);

  // Brisket dewlap under chest
  const brisket = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), hideMat);
  brisket.scale.set(0.76, 1.02, 1.1);
  brisket.position.set(0, 0.74, 0.44);
  bodyPivot.add(brisket);

  // Surface-hugging dairy coat patches built directly from barrelCurve (zero floating edges)
  const makeCowPatchBand = (
    tStart: number,
    tEnd: number,
    angCenter: number,
    angHalf: number
  ): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3(barrelCurve);
    const tSegs = 10;
    const aSegs = 12;
    const positions: number[] = [];
    const indices: number[] = [];
    const worldUp = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const normal = new THREE.Vector3();
    for (let i = 0; i <= tSegs; i++) {
      const u = i / tSegs;
      const t = tStart + (tEnd - tStart) * u;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      side.crossVectors(tangent, worldUp).normalize();
      normal.crossVectors(side, tangent).normalize();
      const { rx, ry } = barrelRadiusAt(t);
      // Taper angular span smoothly at front/rear edges for organic rounded patches
      const edgeTaper = Math.sin(u * Math.PI);
      const span = angHalf * (0.45 + 0.55 * edgeTaper);
      const pad = 0.008;
      for (let j = 0; j <= aSegs; j++) {
        const v = j / aSegs;
        const ang = angCenter + (v * 2 - 1) * span;
        const cx = Math.cos(ang) * (rx + pad);
        const cy = Math.sin(ang) * (ry + pad);
        positions.push(
          p.x + side.x * cx + normal.x * cy,
          p.y + side.y * cx + normal.y * cy,
          p.z + side.z * cx + normal.z * cy
        );
      }
    }
    const stride = aSegs + 1;
    for (let i = 0; i < tSegs; i++) {
      for (let j = 0; j < aSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + j + 1;
        const d = i * stride + j + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, spotMat);
  };
  bodyPivot.add(
    makeCowPatchBand(0.32, 0.72, Math.PI * 0.5 + 0.35, 0.95),
    makeCowPatchBand(0.06, 0.34, Math.PI * 0.5 - 0.5, 0.85),
    makeCowPatchBand(0.55, 0.84, Math.PI * 0.5 - 1.15, 0.55)
  );

  // Sculpted udder with 4 teats tucked beneath rear belly
  const udder = tagPart(new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), muzzleMat), 'cowUdder');
  udder.scale.set(0.96, 0.76, 1.1);
  udder.position.set(0, 0.59, -0.34);
  for (const [tx, tz] of [
    [-0.055, -0.04],
    [0.055, -0.04],
    [-0.045, 0.045],
    [0.045, 0.045]
  ]) {
    const teat = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.01, 0.065, 8), muzzleMat);
    teat.position.set(tx, -0.11, tz);
    udder.add(teat);
  }
  bodyPivot.add(udder);

  // Arched sculpted neck + bovine head
  headPivot.position.set(0, 1.06, 0.62);
  const neckGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, -0.08, -0.06),
      new THREE.Vector3(0, 0.02, 0.14),
      new THREE.Vector3(0, 0.09, 0.3)
    ],
    (t) => ({ rx: 0.21 - t * 0.045, ry: 0.23 - t * 0.04 }),
    10,
    14
  );
  const neck = new THREE.Mesh(neckGeo, hideMat);

  // Contoured skull & elongated muzzle bridge
  const skullPts = [
    new THREE.Vector2(0.0, -0.16),
    new THREE.Vector2(0.16, -0.1),
    new THREE.Vector2(0.195, 0.08),
    new THREE.Vector2(0.16, 0.24),
    new THREE.Vector2(0.13, 0.36),
    new THREE.Vector2(0.0, 0.39)
  ];
  const skullGeo = new THREE.LatheGeometry(skullPts, 18);
  skullGeo.rotateX(Math.PI / 2 + 0.26);
  skullGeo.scale(1.0, 0.96, 1.05);
  const skull = tagPart(new THREE.Mesh(skullGeo, hideMat), 'cowHead');
  skull.position.set(0, 0.08, 0.34);

  const muzzle = tagPart(new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), muzzleMat), 'cowMuzzle');
  muzzle.scale.set(1.18, 0.78, 0.85);
  muzzle.position.set(0, -0.055, 0.63);

  const earPivots: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    // Recessed nostrils
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), nostrilMat);
    nostril.scale.set(0.85, 0.65, 0.6);
    nostril.position.set(side * 0.068, -0.032, 0.735);
    headPivot.add(nostril);

    // Glossy bovine eyes with catchlights
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), eyeMat);
    eye.position.set(side * 0.165, 0.14, 0.42);
    const catchDot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), catchMat);
    catchDot.position.set(side * 0.19, 0.155, 0.44);
    headPivot.add(eye, catchDot);

    // Floppy sculpted ears
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.18, 0.19, 0.27);
    const earGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.12, -0.02, -0.02),
        new THREE.Vector3(side * 0.22, -0.09, -0.04)
      ],
      (t) => ({ rx: Math.sin(t * Math.PI) * 0.06 + 0.018, ry: 0.018 }),
      10,
      8
    );
    const ear = new THREE.Mesh(earGeo, hideMat);
    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), muzzleMat);
    innerEar.scale.set(1.2, 0.5, 0.3);
    innerEar.position.set(side * 0.11, -0.02, 0.015);
    earPivot.add(ear, innerEar);
    headPivot.add(earPivot);
    earPivots.push(earPivot);

    // Curved ivory horns sweeping outward and upward
    const hornGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(side * 0.13, 0.25, 0.28),
        new THREE.Vector3(side * 0.26, 0.31, 0.3),
        new THREE.Vector3(side * 0.31, 0.43, 0.34)
      ],
      (t) => {
        const r = (1 - t * 0.88) * 0.048;
        return { rx: r, ry: r };
      },
      12,
      10
    );
    const horn = tagPart(new THREE.Mesh(hornGeo, hornMat), 'cowHorn');
    headPivot.add(horn);
  }
  headPivot.add(neck, skull, muzzle);
  bodyPivot.add(headPivot);

  // 4 tapered articulated hooved legs with muscular upper joints & knee/hock knobs
  const buildCowLeg = (x: number, z: number, isBack: boolean): THREE.Group => {
    const lp = new THREE.Group();
    lp.position.set(x, 0.66, z);

    const upperPts = [
      new THREE.Vector2(0.062, -0.28),
      new THREE.Vector2(0.088, -0.1),
      new THREE.Vector2(isBack ? 0.138 : 0.115, 0.08),
      new THREE.Vector2(0.0, 0.12)
    ];
    const upper = new THREE.Mesh(new THREE.LatheGeometry(upperPts, 14), hideMat);
    upper.scale.set(0.88, 1, isBack ? 1.2 : 1.0);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), hideMat);
    knee.position.set(0, -0.28, isBack ? -0.025 : 0.015);

    const lowerPts = [
      new THREE.Vector2(0.056, -0.57),
      new THREE.Vector2(0.048, -0.45),
      new THREE.Vector2(0.058, -0.28)
    ];
    const lower = new THREE.Mesh(new THREE.LatheGeometry(lowerPts, 12), hideMat);

    // Split cloven hooves resting accurately at y = -0.66
    const hoofGroup = new THREE.Group();
    for (const s of [-1, 1] as const) {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.095, 8), hoofMat);
      toe.position.set(s * 0.026, -0.612, 0.016);
      hoofGroup.add(toe);
    }
    lp.add(upper, knee, lower, hoofGroup);
    return tagPart(lp, 'cowLeg');
  };

  const fl = buildCowLeg(-0.23, 0.44, false);
  const fr = buildCowLeg(0.23, 0.44, false);
  const bl = buildCowLeg(-0.23, -0.46, true);
  const br = buildCowLeg(0.23, -0.46, true);
  legs.push(fl, fr, bl, br);
  bodyPivot.add(fl, fr, bl, br);

  // Curved S-tail with dark switch tuft
  const tailPivot = tagPart(new THREE.Group(), 'cowTail');
  tailPivot.position.set(0, 0.96, -0.68);
  const tailGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.14, -0.1),
      new THREE.Vector3(0, -0.34, -0.13),
      new THREE.Vector3(0.02, -0.5, -0.09)
    ],
    (t) => ({ rx: 0.028 - t * 0.014, ry: 0.028 - t * 0.014 }),
    14,
    8
  );
  const tail = new THREE.Mesh(tailGeo, hideMat);
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.2, 10), spotMat);
  tuft.position.set(0.02, -0.56, -0.09);
  tuft.rotation.x = Math.PI;
  tailPivot.add(tail, tuft);
  bodyPivot.add(tailPivot);

  return { tailPivot, animParts: { earPivots } };
}

/**
 * Builds the plump feathered teardrop Chicken with tail-fan plumes, scalloped red comb,
 * wattles, two-part golden beak, layered folded wings, and spindly clawed legs.
 */
function buildSculptedChicken(
  bodyPivot: THREE.Group,
  headPivot: THREE.Group,
  legs: THREE.Group[]
): { tailPivot: THREE.Group; animParts: MonsterAnimParts } {
  const featherMat = actorMat({ color: '#f4efe5', roughness: 0.88 }, 0.28, 0.32, 0.04);
  const creamMat = actorMat({ color: '#e6d8c0', roughness: 0.9 }, 0.24, 0.34, 0.03);
  const combMat = actorMat({ color: '#c82b24', roughness: 0.82 }, 0.26, 0.3, 0.04);
  const beakMat = actorMat({ color: '#e3a229', roughness: 0.8 }, 0.26, 0.3, 0.05);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Plump feathered teardrop body
  const bodyPts = [
    new THREE.Vector2(0.0, -0.28),
    new THREE.Vector2(0.14, -0.24),
    new THREE.Vector2(0.24, -0.08),
    new THREE.Vector2(0.25, 0.08),
    new THREE.Vector2(0.18, 0.22),
    new THREE.Vector2(0.0, 0.28)
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 20);
  bodyGeo.rotateX(Math.PI / 2 - 0.18);
  bodyGeo.scale(0.92, 0.94, 1.08);
  const body = tagPart(new THREE.Mesh(bodyGeo, featherMat), 'chickenBody');
  body.position.set(0, 0.38, 0);
  bodyPivot.add(body);

  // Layered folded wings on pivots for subtle flutter
  const wings: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const wingPivot = tagPart(new THREE.Group(), 'chickenWing');
    wingPivot.position.set(side * 0.21, 0.42, 0.02);
    const covert = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), creamMat);
    covert.scale.set(0.32, 0.72, 1.15);
    covert.position.set(side * 0.02, -0.02, -0.04);
    covert.rotation.x = 0.12;
    wingPivot.add(covert);
    for (let f = 0; f < 3; f++) {
      const plume = new THREE.Mesh(
        createTaperedHairLockGeo(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.03, 0.01 - f * 0.038, -0.02),
            new THREE.Vector3(side * 0.045, -0.02 - f * 0.042, -0.15 - f * 0.02),
            new THREE.Vector3(side * 0.03, -0.05 - f * 0.038, -0.25 - f * 0.02)
          ]),
          0.068,
          0.022,
          8
        ),
        f % 2 === 0 ? featherMat : creamMat
      );
      wingPivot.add(plume);
    }
    bodyPivot.add(wingPivot);
    wings.push(wingPivot);
  }

  // Fanned curved tail plumes
  const tailPivot = tagPart(new THREE.Group(), 'chickenTailFan');
  tailPivot.position.set(0, 0.46, -0.22);
  for (let i = -2; i <= 2; i++) {
    const fanAngle = i * 0.24;
    const plume = new THREE.Mesh(
      createTaperedHairLockGeo(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.sin(fanAngle) * 0.1, 0.16, -0.14 - Math.cos(fanAngle) * 0.04),
          new THREE.Vector3(Math.sin(fanAngle) * 0.18, 0.26, -0.25 - Math.cos(fanAngle) * 0.05)
        ]),
        0.075,
        0.022,
        10
      ),
      i === 0 ? creamMat : featherMat
    );
    tailPivot.add(plume);
  }
  bodyPivot.add(tailPivot);

  // Arched neck & head with scalloped comb, wattles & hooked golden beak
  headPivot.position.set(0, 0.49, 0.2);
  const neckGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, -0.04, -0.02),
      new THREE.Vector3(0, 0.08, 0.02),
      new THREE.Vector3(0, 0.16, 0.05)
    ],
    (t) => ({ rx: 0.115 - t * 0.03, ry: 0.115 - t * 0.03 }),
    8,
    12
  );
  const neck = new THREE.Mesh(neckGeo, creamMat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), featherMat);
  head.scale.set(0.92, 1.0, 1.08);
  head.position.set(0, 0.19, 0.06);

  // Scalloped 4-lobe red comb extruded
  const combShape = new THREE.Shape();
  combShape.moveTo(-0.075, 0);
  combShape.quadraticCurveTo(-0.08, 0.085, -0.045, 0.085);
  combShape.quadraticCurveTo(-0.03, 0.115, 0, 0.095);
  combShape.quadraticCurveTo(0.03, 0.125, 0.055, 0.09);
  combShape.quadraticCurveTo(0.085, 0.08, 0.082, 0.02);
  combShape.lineTo(0.07, 0);
  combShape.closePath();
  const combGeo = new THREE.ExtrudeGeometry(combShape, { depth: 0.024, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006 });
  combGeo.center();
  combGeo.rotateY(Math.PI / 2);
  const comb = tagPart(new THREE.Mesh(combGeo, combMat), 'chickenComb');
  comb.position.set(0, 0.305, 0.065);

  // Twin wattles
  for (const s of [-1, 1] as const) {
    const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), combMat);
    wattle.scale.set(0.65, 1.35, 0.85);
    wattle.position.set(s * 0.022, 0.11, 0.165);
    headPivot.add(wattle);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeMat);
    eye.position.set(s * 0.082, 0.21, 0.125);
    const catchDot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), catchMat);
    catchDot.position.set(s * 0.09, 0.218, 0.14);
    headPivot.add(eye, catchDot);
  }

  // Two-part golden beak
  const upperBeak = tagPart(new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 8), beakMat), 'chickenBeak');
  upperBeak.rotation.x = Math.PI * 0.54;
  upperBeak.position.set(0, 0.18, 0.21);
  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 6), beakMat);
  lowerBeak.rotation.x = Math.PI * 0.46;
  lowerBeak.position.set(0, 0.155, 0.19);
  headPivot.add(neck, head, comb, upperBeak, lowerBeak);
  bodyPivot.add(headPivot);

  // Spindly clawed legs with feathered drumsticks resting at y = 0
  for (const side of [-1, 1] as const) {
    const lp = new THREE.Group();
    lp.position.set(side * 0.085, 0.24, 0.0);
    const drumstick = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.02, -0.06),
          new THREE.Vector2(0.06, 0.0),
          new THREE.Vector2(0.045, 0.06)
        ],
        10
      ),
      featherMat
    );
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.19, 8), beakMat);
    shank.position.y = -0.145;
    // 3 forward splayed toes + 1 rear spur claw
    for (const [ang, len] of [
      [-0.45, 0.095],
      [0, 0.115],
      [0.45, 0.095]
    ]) {
      const toe = new THREE.Mesh(new THREE.ConeGeometry(0.011, len, 6), beakMat);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = -ang;
      toe.position.set(Math.sin(ang) * len * 0.45, -0.232, Math.cos(ang) * len * 0.45);
      lp.add(toe);
    }
    const spur = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.06, 6), beakMat);
    spur.rotation.x = -Math.PI / 2;
    spur.position.set(0, -0.232, -0.032);
    lp.add(drumstick, shank, spur);
    bodyPivot.add(lp);
    legs.push(lp);
  }

  return { tailPivot, animParts: { wings } };
}

/**
 * Builds the hunched Goblin / Goblin Raider with pointed swept-back ears, hooked snout,
 * brow ridge, tattered loincloth, rope belt, bowed wrapped legs, clawed arms, and crude weapon.
 */
function buildSculptedGoblin(
  isRaider: boolean,
  bodyPivot: THREE.Group,
  headPivot: THREE.Group,
  legs: THREE.Group[],
  arms: THREE.Group[],
  textures: ProceduralTextureLibrary
): { weaponPivot: THREE.Group } {
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');
  const skinMat = actorMat({ color: isRaider ? '#4e6f2c' : '#5e8238', roughness: 0.84 }, 0.28, 0.34, 0.04);
  const clothMat = actorMat({ color: isRaider ? '#5a2d24' : '#6c4829', roughness: 0.91, side: THREE.DoubleSide, ...fab }, 0.24, 0.36, 0.02);
  const wrapMat = actorMat({ color: '#a5947a', roughness: 0.9, ...fab }, 0.24, 0.34, 0.02);
  const ironMat = actorMat({ color: '#464d59', metalness: 0.36, roughness: 0.8 }, 0.3, 0.34, 0.08);
  const woodMat = actorMat({ color: '#6b4528', roughness: 0.86, ...timber }, 0.24, 0.34, 0.04);
  const toothMat = actorMat({ color: '#ece3cc', roughness: 0.78 }, 0.24, 0.28, 0.05);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

  // Forward-hunched muscular rib/shoulder torso
  const torsoPts = [
    new THREE.Vector2(0.0, 0.38),
    new THREE.Vector2(0.2, 0.42),
    new THREE.Vector2(0.21, 0.54),
    new THREE.Vector2(0.275, 0.74),
    new THREE.Vector2(0.285, 0.89),
    new THREE.Vector2(0.18, 1.0),
    new THREE.Vector2(0.0, 1.02)
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.scale(1.06, 1.0, 0.88);
  const torso = tagPart(new THREE.Mesh(torsoGeo, skinMat), 'goblinTorso');
  torso.position.set(0, 0.0, 0.04);
  torso.rotation.x = 0.28;
  bodyPivot.add(torso);

  // Braided rope belt + tattered ragged loincloth panels
  const ropeBelt = tagPart(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 8, 20), wrapMat), 'waistBelt');
  ropeBelt.rotation.x = Math.PI / 2;
  ropeBelt.position.set(0, 0.47, 0.02);
  bodyPivot.add(ropeBelt);

  for (const dir of [1, -1] as const) {
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-0.15, 0);
    flapShape.lineTo(0.15, 0);
    flapShape.lineTo(0.17, -0.2);
    flapShape.lineTo(0.08, -0.15);
    flapShape.lineTo(0.02, -0.26);
    flapShape.lineTo(-0.07, -0.17);
    flapShape.lineTo(-0.16, -0.24);
    flapShape.closePath();
    const flapGeo = new THREE.ExtrudeGeometry(flapShape, { depth: 0.018, bevelEnabled: false });
    const flap = tagPart(new THREE.Mesh(flapGeo, clothMat), 'tatteredLoincloth');
    flap.position.set(0, 0.46, dir * 0.19);
    if (dir < 0) flap.rotation.y = Math.PI;
    flap.rotation.x = -0.14;
    bodyPivot.add(flap);
  }

  // Diagonal chest leather strap
  const strap = new THREE.Mesh(
    createVariableTubeGeo(
      [
        new THREE.Vector3(-0.2, 0.94, 0.18),
        new THREE.Vector3(0.0, 0.72, 0.29),
        new THREE.Vector3(0.21, 0.48, 0.18),
        new THREE.Vector3(0.17, 0.48, -0.18),
        new THREE.Vector3(-0.19, 0.94, -0.14)
      ],
      () => ({ rx: 0.028, ry: 0.015 }),
      20,
      8,
      false
    ),
    clothMat
  );
  bodyPivot.add(strap);

  if (isRaider) {
    const pauldron = createLayeredPauldron(ironMat, wrapMat, ironMat, -1, 0.88);
    pauldron.position.set(-0.27, 0.91, 0.1);
    bodyPivot.add(pauldron);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), ironMat);
    spike.position.set(-0.32, 1.0, 0.1);
    spike.rotation.z = 0.52;
    bodyPivot.add(spike);
  }

  // Hunched head with hooked snout, jutting brow, tusks & huge swept-back pointed ears
  headPivot.position.set(0, 1.0, 0.18);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.225, 2), skinMat);
  skull.scale.set(1.06, 0.92, 1.08);
  skull.position.y = 0.12;

  // Curved sculpted brow arches conforming to the skull above each glowing eye
  for (const side of [-1, 1] as const) {
    const browArch = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(side * 0.015, 0.195, 0.215),
          new THREE.Vector3(side * 0.095, 0.228, 0.205),
          new THREE.Vector3(side * 0.175, 0.198, 0.155)
        ],
        (t) => ({ rx: Math.sin(t * Math.PI) * 0.022 + 0.016, ry: Math.sin(t * Math.PI) * 0.018 + 0.014 }),
        8,
        8
      ),
      skinMat
    );
    headPivot.add(browArch);
  }

  const snout = tagPart(
    new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0, 0.14, 0.15),
          new THREE.Vector3(0, 0.12, 0.28),
          new THREE.Vector3(0, 0.04, 0.37)
        ],
        (t) => ({ rx: (1 - t * 0.72) * 0.075, ry: (1 - t * 0.68) * 0.068 }),
        10,
        10
      ),
      skinMat
    ),
    'goblinSnout'
  );

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), eyeMat);
    eye.position.set(side * 0.088, 0.165, 0.2);

    const earGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(side * 0.18, 0.15, 0.02),
        new THREE.Vector3(side * 0.36, 0.2, -0.06),
        new THREE.Vector3(side * 0.54, 0.26, -0.18)
      ],
      (t) => ({ rx: (1 - t * 0.85) * 0.072, ry: (1 - t * 0.85) * 0.028 }),
      12,
      8
    );
    const ear = tagPart(new THREE.Mesh(earGeo, skinMat), 'goblinEar');

    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.085, 6), toothMat);
    tusk.position.set(side * 0.075, 0.035, 0.23);
    tusk.rotation.x = -0.35;
    headPivot.add(eye, ear, tusk);
  }
  headPivot.add(skull, snout);
  bodyPivot.add(headPivot);

  // Bowed hunched legs with cloth shin wraps & clawed feet
  for (const side of [-1, 1] as const) {
    const lp = new THREE.Group();
    lp.position.set(side * 0.145, 0.42, 0);
    const legGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.045, -0.19, 0.04),
        new THREE.Vector3(side * 0.015, -0.37, -0.01)
      ],
      (t) => ({ rx: 0.072 - t * 0.02, ry: 0.074 - t * 0.018 }),
      10,
      10
    );
    const legMesh = new THREE.Mesh(legGeo, skinMat);
    const shinWrap = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 6, 12), wrapMat);
    shinWrap.rotation.x = Math.PI / 2;
    shinWrap.position.set(side * 0.025, -0.28, 0.01);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), skinMat);
    foot.scale.set(0.95, 0.52, 1.45);
    foot.position.set(side * 0.015, -0.39, 0.055);
    lp.add(legMesh, shinWrap, foot);
    bodyPivot.add(lp);
    legs.push(lp);
  }

  // Tapered clawed arms with wrist wrappings & weapon pivot
  let weaponPivot!: THREE.Group;
  for (const side of [-1, 1] as const) {
    const ap = new THREE.Group();
    ap.position.set(side * 0.3, 0.88, 0.12);
    const armGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.04, -0.22, 0.06),
        new THREE.Vector3(side * 0.02, -0.44, 0.14)
      ],
      (t) => ({ rx: 0.062 - t * 0.018, ry: 0.062 - t * 0.018 }),
      10,
      10
    );
    const armMesh = new THREE.Mesh(armGeo, skinMat);
    const wristWrap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.016, 6, 12), wrapMat);
    wristWrap.rotation.x = Math.PI / 2 - 0.35;
    wristWrap.position.set(side * 0.025, -0.38, 0.12);
    const paw = createSculptedHand(skinMat, side > 0, side === 1 ? 'fist' : 'relaxed');
    paw.scale.setScalar(0.95);
    paw.position.set(side * 0.02, -0.46, 0.15);
    ap.add(armMesh, wristWrap, paw);

    if (side === 1) {
      weaponPivot = tagPart(new THREE.Group(), 'goblinWeapon');
      if (isRaider) {
        // Curved jagged cleaver/scimitar
        const bladeShape = new THREE.Shape();
        bladeShape.moveTo(0, 0);
        bladeShape.lineTo(0.05, 0.05);
        bladeShape.quadraticCurveTo(0.09, 0.28, 0.02, 0.52);
        bladeShape.lineTo(-0.045, 0.44);
        bladeShape.lineTo(-0.025, 0.32);
        bladeShape.lineTo(-0.055, 0.22);
        bladeShape.lineTo(-0.03, 0.06);
        bladeShape.closePath();
        const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004 });
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 8), woodMat);
        hilt.position.set(0.02, -0.44, 0.22);
        hilt.rotation.x = Math.PI / 2 - 0.2;
        const blade = new THREE.Mesh(bladeGeo, ironMat);
        blade.position.set(0.015, -0.42, 0.3);
        blade.rotation.x = Math.PI / 2 - 0.2;
        weaponPivot.add(hilt, blade);
      } else {
        // Crude curved dagger / spiked club
        const clubGeo = createVariableTubeGeo(
          [
            new THREE.Vector3(0.02, -0.44, 0.08),
            new THREE.Vector3(0.02, -0.44, 0.3),
            new THREE.Vector3(0.02, -0.38, 0.52)
          ],
          (t) => ({ rx: 0.028 + t * 0.048, ry: 0.028 + t * 0.048 }),
          10,
          10
        );
        const club = new THREE.Mesh(clubGeo, woodMat);
        for (const [sx, rot] of [
          [0.075, -Math.PI / 2],
          [-0.075, Math.PI / 2]
        ] as const) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 6), ironMat);
          spike.position.set(0.02 + sx, -0.39, 0.45);
          spike.rotation.z = rot;
          weaponPivot.add(spike);
        }
        weaponPivot.add(club);
      }
      ap.add(weaponPivot);
    } else if (isRaider) {
      const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 16), woodMat);
      buckler.rotation.z = Math.PI / 2;
      buckler.position.set(-0.08, -0.3, 0.16);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 18), ironMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(-0.08, -0.3, 0.16);
      ap.add(buckler, rim);
    }
    bodyPivot.add(ap);
    arms.push(ap);
  }

  return { weaponPivot };
}

/**
 * Builds the arched hunched Giant Rat with elongated pointed snout, incisors, whiskers,
 * small curved horns, rounded ears, clawed legs, and long tapered segmented curved tail.
 */
function buildSculptedRat(
  bodyPivot: THREE.Group,
  headPivot: THREE.Group,
  legs: THREE.Group[]
): { tailPivot: THREE.Group } {
  const furMat = actorMat({ color: '#6e5a48', roughness: 0.91 }, 0.26, 0.34, 0.03);
  const darkFurMat = actorMat({ color: '#45382c', roughness: 0.92 }, 0.22, 0.36, 0.02);
  const bellyMat = actorMat({ color: '#9c8672', roughness: 0.9 }, 0.24, 0.34, 0.02);
  const pinkMat = actorMat({ color: '#c88e88', roughness: 0.84 }, 0.26, 0.32, 0.04);
  const hornMat = actorMat({ color: '#2b221e', roughness: 0.8 }, 0.28, 0.32, 0.05);
  const toothMat = actorMat({ color: '#f3ebd4', roughness: 0.78 }, 0.24, 0.28, 0.05);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });

  // Arched dorsal spine hunched body
  const bodyGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, 0.22, -0.48),
      new THREE.Vector3(0, 0.36, -0.22),
      new THREE.Vector3(0, 0.39, 0.06),
      new THREE.Vector3(0, 0.31, 0.34)
    ],
    (t) => ({
      rx: 0.12 + Math.sin(t * Math.PI) * 0.17,
      ry: 0.11 + Math.sin(t * Math.PI) * 0.16
    }),
    18,
    16
  );
  const torso = tagPart(new THREE.Mesh(bodyGeo, furMat), 'ratTorso');
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), bellyMat);
  belly.scale.set(0.88, 0.55, 1.38);
  belly.position.set(0, 0.2, -0.02);
  bodyPivot.add(torso, belly);

  // Subtle spine ridge tufts
  for (let i = 0; i < 4; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.1, 6), darkFurMat);
    tuft.position.set(0, 0.5 - Math.abs(i - 1.5) * 0.045, -0.24 + i * 0.14);
    tuft.rotation.x = -0.55;
    bodyPivot.add(tuft);
  }

  // Elongated pointed snout head + whiskers + incisors + small curved horns
  headPivot.position.set(0, 0.31, 0.34);
  const snoutGeo = createVariableTubeGeo(
    [
      new THREE.Vector3(0, 0.01, -0.06),
      new THREE.Vector3(0, 0.02, 0.12),
      new THREE.Vector3(0, -0.01, 0.3),
      new THREE.Vector3(0, -0.025, 0.42)
    ],
    (t) => ({
      rx: (1 - t * 0.78) * 0.165,
      ry: (1 - t * 0.76) * 0.145
    }),
    12,
    14
  );
  const snout = tagPart(new THREE.Mesh(snoutGeo, furMat), 'ratSnout');
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), pinkMat);
  nose.position.set(0, -0.026, 0.43);

  for (const side of [-1, 1] as const) {
    // Large rounded cupped ears
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), pinkMat);
    ear.scale.set(0.95, 1.05, 0.3);
    ear.position.set(side * 0.15, 0.155, -0.02);
    ear.rotation.z = side * -0.25;

    // Small curved dark horns sweeping back above the brow
    const horn = tagPart(
      new THREE.Mesh(
        createVariableTubeGeo(
          [
            new THREE.Vector3(side * 0.075, 0.115, 0.06),
            new THREE.Vector3(side * 0.105, 0.21, -0.01),
            new THREE.Vector3(side * 0.085, 0.275, -0.1)
          ],
          (t) => ({ rx: (1 - t * 0.85) * 0.026, ry: (1 - t * 0.85) * 0.026 }),
          10,
          8
        ),
        hornMat
      ),
      'ratHorn'
    );

    // Fierce eyes
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeMat);
    eye.position.set(side * 0.1, 0.06, 0.14);

    // Upper incisors
    const incisor = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 6), toothMat);
    incisor.rotation.x = Math.PI + 0.12;
    incisor.position.set(side * 0.018, -0.07, 0.37);

    // 3 sweeping whiskers per side
    for (const pitch of [-0.22, 0, 0.22]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.002, 0.28, 6), bellyMat);
      w.rotation.z = Math.PI / 2 + pitch * side;
      w.rotation.y = side * -0.18;
      w.position.set(side * 0.14, -0.025 + pitch * 0.07, 0.29);
      headPivot.add(w);
    }

    headPivot.add(ear, horn, eye, incisor);
  }
  headPivot.add(snout, nose);
  bodyPivot.add(headPivot);

  // Hunched muscled limbs & clawed paws resting at y = 0
  for (const [lx, lz, isBack] of [
    [-0.17, 0.22, false],
    [0.17, 0.22, false],
    [-0.2, -0.28, true],
    [0.2, -0.28, true]
  ] as const) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.21, lz);
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(isBack ? 0.11 : 0.07, 10, 8), furMat);
    haunch.scale.set(0.78, 1.0, 1.2);
    haunch.position.set(0, -0.04, 0);
    const limb = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0, -0.04, 0),
          new THREE.Vector3(0, -0.18, 0.04)
        ],
        (t) => ({ rx: 0.042 - t * 0.014, ry: 0.042 - t * 0.014 }),
        6,
        8
      ),
      furMat
    );
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), pinkMat);
    paw.scale.set(0.9, 0.5, 1.35);
    paw.position.set(0, -0.185, 0.055);
    lp.add(haunch, limb, paw);
    bodyPivot.add(lp);
    legs.push(lp);
  }

  // Long tapered segmented curved tail
  const tailPivot = tagPart(new THREE.Group(), 'ratTail');
  tailPivot.position.set(0, 0.24, -0.46);
  const tailPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.06, -0.24),
    new THREE.Vector3(0.09, -0.02, -0.52),
    new THREE.Vector3(-0.04, 0.06, -0.78)
  ];
  const tailGeo = createVariableTubeGeo(
    tailPts,
    (t) => {
      const r = Math.max(0.008, (1 - t * 0.85) * 0.042);
      return { rx: r, ry: r };
    },
    22,
    10
  );
  const tailMesh = new THREE.Mesh(tailGeo, pinkMat);
  const tailCurve = new THREE.CatmullRomCurve3(tailPts);
  for (let s = 1; s <= 6; s++) {
    const t = s / 7;
    const p = tailCurve.getPointAt(t);
    const r = Math.max(0.012, (1 - t * 0.82) * 0.045);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.005, 6, 10), darkFurMat);
    ring.position.copy(p);
    tailPivot.add(ring);
  }
  tailPivot.add(tailMesh);
  bodyPivot.add(tailPivot);

  return { tailPivot };
}

/** Builds a bone segment with slender waisted shaft and flared knobby joint ends. */
function createBoneMesh(length: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const half = length * 0.5;
  const pts = [
    new THREE.Vector2(0.0, -half),
    new THREE.Vector2(radius * 1.45, -half + 0.025),
    new THREE.Vector2(radius * 0.82, -half + 0.075),
    new THREE.Vector2(radius * 0.68, 0),
    new THREE.Vector2(radius * 0.82, half - 0.075),
    new THREE.Vector2(radius * 1.45, half - 0.025),
    new THREE.Vector2(0.0, half)
  ];
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 12), mat);
}

/**
 * Builds the true bone-ribbed Skeleton Archer with notched vertebra spine, 5 pairs of
 * curved open ribs, flared pelvic ilium, deep-socketed skull with teeth, knobby socketed
 * limb bones, tattered hood/pauldrons, quiver, and bone warbow.
 */
function buildSculptedSkeleton(
  bodyPivot: THREE.Group,
  headPivot: THREE.Group,
  legs: THREE.Group[],
  arms: THREE.Group[],
  textures: ProceduralTextureLibrary
): { weaponPivot: THREE.Group } {
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');
  const boneMat = actorMat({ color: '#dfd6c4', roughness: 0.84 }, 0.28, 0.32, 0.05);
  const darkBoneMat = actorMat({ color: '#aba08b', roughness: 0.88 }, 0.24, 0.36, 0.03);
  const ragMat = actorMat({ color: '#33303d', roughness: 0.92, side: THREE.DoubleSide, ...fab }, 0.24, 0.36, 0.02);
  const woodMat = actorMat({ color: '#64422a', roughness: 0.86, ...timber }, 0.24, 0.34, 0.04);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const socketMat = new THREE.MeshBasicMaterial({ color: '#141118' });

  // Sculpted pelvic bone (wing-like ilium + sacrum)
  const pelvisShape = new THREE.Shape();
  pelvisShape.moveTo(0, 0.06);
  pelvisShape.quadraticCurveTo(0.18, 0.14, 0.21, 0.0);
  pelvisShape.quadraticCurveTo(0.18, -0.1, 0.08, -0.11);
  pelvisShape.lineTo(0, -0.05);
  pelvisShape.lineTo(-0.08, -0.11);
  pelvisShape.quadraticCurveTo(-0.18, -0.1, -0.21, 0.0);
  pelvisShape.quadraticCurveTo(-0.18, 0.14, 0, 0.06);
  const pelvisGeo = new THREE.ExtrudeGeometry(pelvisShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
  pelvisGeo.center();
  const pelvis = tagPart(new THREE.Mesh(pelvisGeo, boneMat), 'skeletonPelvis');
  pelvis.position.set(0, 0.8, 0);
  bodyPivot.add(pelvis);

  // Notched vertebra spine column
  const spineGroup = tagPart(new THREE.Group(), 'skeletonSpine');
  for (let v = 0; v < 7; v++) {
    const vy = 0.88 + v * 0.088;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.058, 10), boneMat);
    disc.position.set(0, vy, -0.04);
    const proc = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.055), darkBoneMat);
    proc.position.set(0, vy, -0.09);
    spineGroup.add(disc, proc);
  }
  bodyPivot.add(spineGroup);

  // Individually sculpted curved ribcage (5 pairs flanking spine to sternum)
  const ribcage = tagPart(new THREE.Group(), 'skeletonRibcage');
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.034), boneMat);
  sternum.position.set(0, 1.19, 0.145);
  ribcage.add(sternum);

  for (let r = 0; r < 5; r++) {
    const ry = 0.99 + r * 0.082;
    const spread = 0.165 + Math.sin((r / 4) * Math.PI) * 0.055;
    for (const side of [-1, 1] as const) {
      const ribGeo = createVariableTubeGeo(
        [
          new THREE.Vector3(side * 0.03, ry, -0.045),
          new THREE.Vector3(side * spread, ry - 0.012, 0.02),
          new THREE.Vector3(side * spread * 0.65, ry - 0.018, 0.135),
          new THREE.Vector3(side * 0.028, ry, 0.145)
        ],
        () => ({ rx: 0.018, ry: 0.014 }),
        12,
        8
      );
      ribcage.add(new THREE.Mesh(ribGeo, boneMat));
    }
  }
  // Paired clavicles
  for (const side of [-1, 1] as const) {
    const clav = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0, 1.37, 0.12),
          new THREE.Vector3(side * 0.15, 1.39, 0.06),
          new THREE.Vector3(side * 0.27, 1.36, 0.0)
        ],
        () => ({ rx: 0.018, ry: 0.018 }),
        8,
        8
      ),
      boneMat
    );
    ribcage.add(clav);
  }
  bodyPivot.add(ribcage);

  // Tattered undead mantle/pauldrons over shoulders
  const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 18, Math.PI * 1.4), ragMat);
  mantle.rotation.x = Math.PI / 2;
  mantle.rotation.z = -Math.PI * 0.2;
  mantle.position.set(0, 1.38, -0.01);
  bodyPivot.add(mantle);

  // Quiver with feathered arrows across back
  const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.54, 12), woodMat);
  quiver.position.set(-0.14, 1.18, -0.2);
  quiver.rotation.z = 0.34;
  for (let i = -1; i <= 1; i++) {
    const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 5), ragMat);
    fletch.position.set(-0.22 + i * 0.028, 1.48, -0.2);
    fletch.rotation.z = 0.34;
    bodyPivot.add(fletch);
  }
  bodyPivot.add(quiver);

  // Bony skull with deep dark recessed eye sockets, soul-eyes, nasal cavity & teeth jaw
  headPivot.position.set(0, 1.45, 0);
  const cranium = tagPart(new THREE.Mesh(new THREE.IcosahedronGeometry(0.185, 2), boneMat), 'skeletonSkull');
  cranium.scale.set(0.95, 1.06, 1.04);
  cranium.position.y = 0.19;
  const nasal = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 3), socketMat);
  nasal.position.set(0, 0.135, 0.175);
  const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.028, 8, 14, Math.PI), boneMat);
  jaw.rotation.x = Math.PI / 2 + 0.1;
  jaw.rotation.z = Math.PI;
  jaw.position.set(0, 0.065, 0.08);
  // Sculpted tooth row
  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.018), boneMat);
    tooth.position.set(t * 0.024, 0.095, 0.158 - Math.abs(t) * 0.012);
    headPivot.add(tooth);
  }
  for (const side of [-1, 1] as const) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), socketMat);
    socket.scale.set(1.05, 0.9, 0.55);
    socket.position.set(side * 0.07, 0.195, 0.155);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eye.position.set(side * 0.07, 0.195, 0.182);
    headPivot.add(socket, eye);
  }
  // Draped undead cowl framing the skull sides and back
  const cowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    ragMat
  );
  cowl.scale.set(1.06, 1.08, 1.14);
  cowl.position.set(0, 0.195, -0.045);
  cowl.rotation.x = -0.5;
  const cowlDrape = new THREE.Mesh(
    createVariableTubeGeo(
      [
        new THREE.Vector3(0, 0.34, -0.14),
        new THREE.Vector3(0, 0.2, -0.25),
        new THREE.Vector3(0, 0.04, -0.27)
      ],
      (t) => ({ rx: 0.16 - t * 0.04, ry: 0.07 - t * 0.02 }),
      8,
      8
    ),
    ragMat
  );
  headPivot.add(cranium, nasal, jaw, cowl, cowlDrape);
  bodyPivot.add(headPivot);

  // Socketed knobby bone legs resting at y = 0
  for (const side of [-1, 1] as const) {
    const lp = new THREE.Group();
    lp.position.set(side * 0.12, 0.8, 0);
    const femur = createBoneMesh(0.36, 0.032, boneMat);
    femur.position.y = -0.2;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), boneMat);
    knee.position.y = -0.4;
    const tibia = createBoneMesh(0.34, 0.026, boneMat);
    tibia.position.y = -0.59;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 0.18), boneMat);
    foot.position.set(0, -0.78, 0.048);
    lp.add(femur, knee, tibia, foot);
    bodyPivot.add(lp);
    legs.push(lp);
  }

  // Socketed knobby bone arms + curved bone-reinforced warbow
  let weaponPivot!: THREE.Group;
  for (const side of [-1, 1] as const) {
    const ap = new THREE.Group();
    ap.position.set(side * 0.285, 1.35, 0);
    const humerus = createBoneMesh(0.26, 0.026, boneMat);
    humerus.position.y = -0.14;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), boneMat);
    elbow.position.y = -0.28;
    const forearm = createBoneMesh(0.24, 0.022, boneMat);
    forearm.position.set(0, -0.4, 0.05);
    forearm.rotation.x = -0.4;
    ap.add(humerus, elbow, forearm);

    if (side === -1) {
      weaponPivot = tagPart(new THREE.Group(), 'skeletonBow');
      const bowPts = [
        new THREE.Vector3(0, -0.48, -0.09),
        new THREE.Vector3(0, -0.22, 0.16),
        new THREE.Vector3(0, 0, 0.22),
        new THREE.Vector3(0, 0.22, 0.16),
        new THREE.Vector3(0, 0.48, -0.09)
      ];
      const bow = new THREE.Mesh(
        createVariableTubeGeo(bowPts, (t) => ({ rx: 0.024 - Math.abs(t - 0.5) * 0.014, ry: 0.022 }), 18, 8),
        woodMat
      );
      bow.position.set(0, -0.28, 0.24);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.94, 4), boneMat);
      string.position.set(0, -0.28, 0.15);
      weaponPivot.add(bow, string);
      ap.add(weaponPivot);
    }
    bodyPivot.add(ap);
    arms.push(ap);
  }

  return { weaponPivot };
}

/**
 * Builds the towering bark-limbed forest guardian Ent with furrowed twisted trunk,
 * glowing mossy hollow eyes, gnarly shoulder boughs, branching root-legs, leafy canopy
 * crest, and drooping vine arms. Exported standalone and also wired via createSculptedMonster.
 */
export function createSculptedEnt(
  textures: ProceduralTextureLibrary,
  enemyId = 'ent'
): ArticulatedMonsterRig {
  const root = new THREE.Group();
  root.userData.charArchetype = 'ent';
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  const vines: THREE.Group[] = [];
  root.add(bodyPivot);

  const barkMaps = woodMaps(textures, 'bark');
  const barkMat = actorMat({ color: '#4d3a2c', roughness: 0.92, ...barkMaps }, 0.26, 0.38, 0.03);
  const darkBarkMat = actorMat({ color: '#33251b', roughness: 0.94, ...barkMaps }, 0.22, 0.4, 0.02);
  const mossMat = actorMat({ color: '#3d6e35', roughness: 0.9 }, 0.28, 0.34, 0.04);
  const leafDarkMat = actorMat({ color: '#274d2c', roughness: 0.88 }, 0.26, 0.36, 0.04);
  const leafGlowMat = actorMat({ color: '#5fa346', roughness: 0.84 }, 0.3, 0.3, 0.05);
  const glowEyeMat = new THREE.MeshStandardMaterial({
    color: '#a7f3d0',
    emissive: '#34d399',
    emissiveIntensity: 1.85,
    roughness: 0.2
  });
  const hollowMat = new THREE.MeshBasicMaterial({ color: '#140f0c' });

  // Twisted furrowed trunk torso
  const trunkPts = [
    new THREE.Vector2(0.0, 0.6),
    new THREE.Vector2(0.46, 0.68),
    new THREE.Vector2(0.38, 1.05),
    new THREE.Vector2(0.48, 1.48),
    new THREE.Vector2(0.56, 1.88),
    new THREE.Vector2(0.42, 2.2),
    new THREE.Vector2(0.0, 2.25)
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkPts, 22);
  const pos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x) + y * 0.65;
    const furrow = 1 + Math.sin(ang * 7) * 0.12 + Math.cos(ang * 11 + y * 1.4) * 0.05;
    pos.setXYZ(i, x * furrow * 1.06, y, z * furrow * 0.92);
  }
  trunkGeo.computeVertexNormals();
  const trunk = tagPart(new THREE.Mesh(trunkGeo, barkMat), 'entTrunk');
  bodyPivot.add(trunk);

  // Carved hollow face with glowing mossy spirit eyes
  headPivot.position.set(0, 1.72, 0.38);
  for (const side of [-1, 1] as const) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hollowMat);
    socket.scale.set(1.1, 0.72, 0.5);
    socket.position.set(side * 0.16, 0.14, 0.06);
    const eye = tagPart(new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), glowEyeMat), 'entGlowingEye');
    eye.position.set(side * 0.16, 0.14, 0.11);
    const brow = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(side * 0.04, 0.25, 0.12),
          new THREE.Vector3(side * 0.2, 0.28, 0.14),
          new THREE.Vector3(side * 0.3, 0.21, 0.04)
        ],
        (t) => ({ rx: (1 - t * 0.5) * 0.055, ry: 0.042 }),
        8,
        8
      ),
      darkBarkMat
    );
    headPivot.add(socket, eye, brow);
  }
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), hollowMat);
  maw.scale.set(1.2, 0.65, 0.45);
  maw.position.set(0, -0.05, 0.08);
  headPivot.add(maw);
  bodyPivot.add(headPivot);

  // Gnarly crown boughs & layered leafy canopy crest
  const canopyGroup = tagPart(new THREE.Group(), 'entCanopy');
  for (const [bx, bz, h, tilt] of [
    [-0.28, -0.1, 0.75, 0.45],
    [0.3, 0.05, 0.85, -0.42],
    [0.0, -0.22, 0.9, 0.15]
  ]) {
    const bough = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(bx * 0.4, 2.08, bz * 0.4),
          new THREE.Vector3(bx, 2.38, bz),
          new THREE.Vector3(bx * 1.65, 2.1 + h, bz * 1.35)
        ],
        (t) => ({ rx: (1 - t * 0.75) * 0.12, ry: (1 - t * 0.75) * 0.12 }),
        10,
        8
      ),
      darkBarkMat
    );
    bough.rotation.z = tilt * 0.2;
    canopyGroup.add(bough);
  }
  const leafSpecs: Array<[number, number, number, number, THREE.Material]> = [
    [0, 2.75, 0, 0.52, mossMat],
    [-0.45, 2.6, -0.1, 0.42, leafDarkMat],
    [0.48, 2.62, 0.12, 0.44, leafGlowMat],
    [-0.18, 2.95, 0.18, 0.36, leafGlowMat],
    [0.24, 2.9, -0.2, 0.38, leafDarkMat]
  ];
  for (const [lx, ly, lz, r, mat] of leafSpecs) {
    const cluster = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
    cluster.scale.set(1.22, 0.74, 1.15);
    cluster.position.set(lx, ly, lz);
    canopyGroup.add(cluster);
  }
  bodyPivot.add(canopyGroup);

  // Branching root-legs planted solidly at y = 0
  for (const side of [-1, 1] as const) {
    const lp = tagPart(new THREE.Group(), 'entRootLeg');
    lp.position.set(side * 0.32, 0.74, 0);
    const trunkLeg = new THREE.Mesh(
      createVariableTubeGeo(
        [
          new THREE.Vector3(0, 0.04, 0),
          new THREE.Vector3(side * 0.06, -0.35, 0.03),
          new THREE.Vector3(side * 0.04, -0.68, 0)
        ],
        (t) => ({ rx: 0.17 + t * 0.03, ry: 0.17 + t * 0.03 }),
        10,
        10
      ),
      barkMat
    );
    lp.add(trunkLeg);
    for (const [ang, len] of [
      [-0.55, 0.36],
      [0, 0.42],
      [0.55, 0.34]
    ]) {
      const toe = new THREE.Mesh(
        createVariableTubeGeo(
          [
            new THREE.Vector3(0, -0.58, 0),
            new THREE.Vector3(Math.sin(ang) * len * 0.6, -0.69, Math.cos(ang) * len * 0.6),
            new THREE.Vector3(Math.sin(ang) * len, -0.73, Math.cos(ang) * len)
          ],
          (t) => ({ rx: (1 - t * 0.75) * 0.095, ry: (1 - t * 0.75) * 0.075 }),
          8,
          8
        ),
        darkBarkMat
      );
      lp.add(toe);
    }
    bodyPivot.add(lp);
    legs.push(lp);
  }

  // Gnarly shoulder boughs & heavy drooping vine arms
  for (const side of [-1, 1] as const) {
    const ap = tagPart(new THREE.Group(), 'entVineArm');
    ap.position.set(side * 0.56, 1.88, 0.04);
    const shoulderMoss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), mossMat);
    shoulderMoss.scale.set(1.2, 0.68, 1.05);
    shoulderMoss.position.set(side * 0.08, 0.18, 0);
    const armGeo = createVariableTubeGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.24, -0.45, 0.08),
        new THREE.Vector3(side * 0.32, -1.02, 0.22)
      ],
      (t) => ({ rx: 0.15 - t * 0.035, ry: 0.15 - t * 0.035 }),
      12,
      10
    );
    const armMesh = new THREE.Mesh(armGeo, barkMat);

    // Multi-branch twig claws
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(
        createVariableTubeGeo(
          [
            new THREE.Vector3(side * 0.32, -1.0, 0.22),
            new THREE.Vector3(side * 0.32 + c * 0.09, -1.16, 0.31),
            new THREE.Vector3(side * 0.32 + c * 0.11, -1.28, 0.28)
          ],
          (t) => ({ rx: (1 - t * 0.8) * 0.045, ry: (1 - t * 0.8) * 0.045 }),
          6,
          6
        ),
        darkBarkMat
      );
      ap.add(claw);
    }

    // Hanging drooping vine tendrils
    const vinePivot = tagPart(new THREE.Group(), 'entVine');
    vinePivot.position.set(side * 0.22, -0.35, 0.06);
    for (let v = 0; v < 2; v++) {
      const vine = new THREE.Mesh(
        createVariableTubeGeo(
          [
            new THREE.Vector3(v * side * 0.08, 0, v * 0.06),
            new THREE.Vector3(v * side * 0.12, -0.38, v * 0.04 + 0.05),
            new THREE.Vector3(v * side * 0.06, -0.78, v * 0.02 - 0.04)
          ],
          (t) => ({ rx: (1 - t * 0.7) * 0.024, ry: (1 - t * 0.7) * 0.024 }),
          10,
          6
        ),
        leafGlowMat
      );
      vinePivot.add(vine);
    }
    vines.push(vinePivot);

    ap.add(shoulderMoss, armMesh, vinePivot);
    bodyPivot.add(ap);
    arms.push(ap);
  }

  const hitRadius = 1.15;
  const hitHeight = 2.8;
  const barOffsetY = 3.55;
  const tagOffsetY = 3.9;

  const shadow = createContactShadowDisc(1.25, 1.25, 0.56, false);
  root.add(shadow);
  const hitCyl = makeHitCylinder(hitRadius, hitHeight);
  root.add(hitCyl);
  applyShadowRecursive(root);
  setShadow(hitCyl, false, false);

  root.userData.animParts = { vines } satisfies MonsterAnimParts;

  return {
    enemyId,
    root,
    bodyPivot,
    headPivot,
    legs,
    arms,
    hoverBaseY: 0,
    hitRadius,
    barOffsetY,
    tagOffsetY,
    phaseOffset: enemyId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.19,
    isFloating: false
  };
}

/**
 * Factory creating Phase 3 sculpted monster/creature rigs for cow, chicken, goblin,
 * goblin_raider, field_rat, skeleton_archer, and ent/elder_ent. Delegates all other
 * enemy IDs cleanly to createArticulatedMonster so zero existing enemies regress.
 */
export function createSculptedMonster(
  enemyId: string,
  enemyDef: EnemyDef,
  textures: ProceduralTextureLibrary
): ArticulatedMonsterRig {
  if (enemyId === 'ent' || enemyId === 'elder_ent') {
    return createSculptedEnt(textures, enemyId);
  }

  const normalizedId = enemyId.toLowerCase();
  const normalizedName = (enemyDef?.name ?? '').toLowerCase();
  const isCow = normalizedId.includes('cow') || normalizedName.includes('cow');

  const isUpgraded =
    isCow ||
    enemyId === 'chicken' ||
    enemyId === 'goblin' ||
    enemyId === 'goblin_raider' ||
    enemyId === 'field_rat' ||
    enemyId === 'skeleton_archer';

  if (!isUpgraded) {
    return createArticulatedMonster(enemyId, enemyDef, textures);
  }

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  let tailPivot: THREE.Group | undefined;
  let weaponPivot: THREE.Group | undefined;
  let animParts: MonsterAnimParts = {};
  let hitRadius = 0.75;
  let hitHeight = 1.6;
  let barOffsetY = 2.62;
  let tagOffsetY = 2.92;
  root.add(bodyPivot);

  if (isCow) {
    root.userData.charArchetype = 'cow';
    hitRadius = 1.05;
    hitHeight = 1.45;
    barOffsetY = 2.35;
    tagOffsetY = 2.95;
    const built = buildSculptedCow(bodyPivot, headPivot, legs, textures);
    tailPivot = built.tailPivot;
    animParts = built.animParts;
  } else if (enemyId === 'chicken') {
    root.userData.charArchetype = 'chicken';
    hitRadius = 0.56;
    hitHeight = 0.78;
    barOffsetY = 1.45;
    tagOffsetY = 1.92;
    const built = buildSculptedChicken(bodyPivot, headPivot, legs);
    tailPivot = built.tailPivot;
    animParts = built.animParts;
  } else if (enemyId === 'goblin' || enemyId === 'goblin_raider') {
    root.userData.charArchetype = 'goblin';
    hitRadius = 0.72;
    hitHeight = 1.45;
    barOffsetY = 2.28;
    tagOffsetY = 2.54;
    const built = buildSculptedGoblin(enemyId === 'goblin_raider', bodyPivot, headPivot, legs, arms, textures);
    weaponPivot = built.weaponPivot;
  } else if (enemyId === 'field_rat') {
    root.userData.charArchetype = 'rat';
    hitRadius = 0.72;
    hitHeight = 0.95;
    barOffsetY = 1.95;
    tagOffsetY = 2.48;
    const built = buildSculptedRat(bodyPivot, headPivot, legs);
    tailPivot = built.tailPivot;
  } else if (enemyId === 'skeleton_archer') {
    root.userData.charArchetype = 'skeleton';
    hitRadius = 0.72;
    hitHeight = 1.82;
    barOffsetY = 2.64;
    tagOffsetY = 2.92;
    const built = buildSculptedSkeleton(bodyPivot, headPivot, legs, arms, textures);
    weaponPivot = built.weaponPivot;
  }

  root.userData.animParts = animParts;

  const shadowRadius = Math.max(0.45, Math.min(1.65, hitRadius * 1.15));
  const monsterContactShadow = createContactShadowDisc(shadowRadius, shadowRadius, 0.52, false);
  root.add(monsterContactShadow);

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
    hoverBaseY: 0,
    hitRadius,
    barOffsetY,
    tagOffsetY,
    phaseOffset,
    isFloating: false
  };
}

/**
 * Enhanced creature animation adding idle breathing, head bob/tilt, wing flutter,
 * vine sway, ear twitch, and crisp wind-up + swing attack motion.
 */
export function animateSculptedMonster(rig: ArticulatedMonsterRig, opts: MonsterAnimOptions): void {
  animateMonster(rig, opts);
  const { time, isMoving, movePhase, attackPulse, isDead } = opts;
  if (isDead) return;

  const t = time + rig.phaseOffset;
  const archetype = rig.root.userData.charArchetype as FantasyCharArchetype | undefined;
  const parts = (rig.root.userData.animParts ?? {}) as MonsterAnimParts;

  // Subtle idle breathing expansion
  const breath = Math.sin(t * (archetype === 'cow' ? 1.5 : archetype === 'chicken' ? 3.4 : 2.3));
  const breathScale = 1 + (isMoving ? Math.sin(movePhase * 2) * 0.014 : breath * 0.02);
  rig.bodyPivot.scale.set(1, breathScale, 1);

  // Expressive head bob & tilt
  rig.headPivot.rotation.x = isMoving
    ? Math.sin(movePhase * 2) * (archetype === 'chicken' ? 0.16 : 0.06)
    : breath * (archetype === 'chicken' ? 0.06 : 0.032);
  rig.headPivot.rotation.z = Math.sin(t * 0.9) * 0.04;

  // Crisp wind-up + swing attack curve
  if (attackPulse > 0.01) {
    const p = Math.min(1, Math.max(0, attackPulse));
    const lunge = p < 0.35 ? -Math.sin((p / 0.35) * Math.PI * 0.5) * 0.22 : Math.sin(((p - 0.35) / 0.65) * Math.PI) * 0.34;
    rig.bodyPivot.rotation.x = lunge * 0.45;
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = lunge * 2.4;
    }
    if (rig.arms.length > 0) {
      rig.arms[rig.arms.length - 1].rotation.x = p < 0.35 ? -1.4 * (p / 0.35) : -1.4 + 2.1 * ((p - 0.35) / 0.65);
    }
  }

  // Wing flutter for chickens
  if (parts.wings && parts.wings.length === 2) {
    const flutter = isMoving
      ? Math.sin(movePhase * 2) * 0.28 + 0.18
      : attackPulse > 0.01
        ? Math.sin(attackPulse * Math.PI * 4) * 0.55 + 0.35
        : Math.sin(t * 1.9) * 0.05;
    parts.wings[0].rotation.z = flutter;
    parts.wings[1].rotation.z = -flutter;
  }

  // Hanging vine sway for Ents
  if (parts.vines) {
    for (let i = 0; i < parts.vines.length; i++) {
      parts.vines[i].rotation.x = Math.sin(t * 1.6 + i * 1.3) * 0.14 + (isMoving ? 0.16 : 0);
      parts.vines[i].rotation.z = Math.cos(t * 1.2 + i) * 0.08;
    }
  }

  // Occasional lazy ear twitch for cows
  if (parts.earPivots) {
    for (let i = 0; i < parts.earPivots.length; i++) {
      parts.earPivots[i].rotation.z = (i === 0 ? 1 : -1) * Math.sin(t * 1.4 + i * 2.1) * 0.08;
    }
  }
}

function clearAndDisposeSocket(socket: THREE.Group): void {
  for (const child of [...socket.children]) {
    disposeObject3D(child);
    socket.remove(child);
  }
}

function setRigHandPose(hand: THREE.Group, pose: 'open' | 'fist' | 'relaxed'): void {
  const mirror = hand.userData.mirror === true;
  const s = mirror ? -1 : 1;
  const fingers = (hand.userData.fingers ?? []) as THREE.Mesh[];
  const thumb = hand.userData.thumb as THREE.Mesh | undefined;
  if (!thumb) return;
  if (pose === 'fist') {
    for (const finger of fingers) finger.rotation.set(2.05, 0, 0);
    thumb.rotation.set(0.35, 0, s * 0.85);
  } else if (pose === 'relaxed') {
    for (const finger of fingers) finger.rotation.set(1.75, 0, 0);
    thumb.rotation.set(0.5, 0, s * 0.55);
  } else {
    for (const finger of fingers) finger.rotation.set(0.95, 0, 0);
    thumb.rotation.set(0.45, 0, s * 0.65);
  }
}

function buildSculptedCapeGroup(
  itemId: string,
  baseCapeColor: string
): { group: THREE.Group; capeMesh: THREE.Mesh; basePositions: Float32Array } {
  const group = new THREE.Group();
  group.name = `cape_${itemId}`;
  const isWarden = itemId === 'warden_cape';
  const capeColor = isWarden ? '#6e1f2a' : itemId === 'travelers_cape' ? '#2e5939' : baseCapeColor;
  const mat = new THREE.MeshStandardMaterial({
    color: capeColor,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  applyTwilightShader(mat, { rimStrength: 0.3, shadowStrength: 0.38, celSpecular: 0.04 });
  mat.userData.ownedByEquip = true;

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e8bc52',
    metalness: 0.38,
    roughness: 0.78
  });
  applyTwilightShader(goldMat, { rimStrength: 0.32, shadowStrength: 0.3, celSpecular: 0.09 });
  goldMat.userData.ownedByEquip = true;

  const { geo: capeGeo, basePositions } = createDetailedCapeGeometry(
    isWarden ? 0.68 : 0.62,
    isWarden ? 0.98 : 0.94
  );
  const capeMesh = new THREE.Mesh(capeGeo, mat);
  capeMesh.position.set(0, -0.45, -0.045);

  const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), goldMat);
  claspL.position.set(-0.185, 0.02, 0.1);
  const claspR = claspL.clone();
  claspR.position.x = 0.185;
  group.add(capeMesh, claspL, claspR);

  if (isWarden) {
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.02), goldMat);
    trimBar.position.set(0, -0.02, -0.03);
    group.add(trimBar);
  }

  applyShadowRecursive(group);
  return { group, capeMesh, basePositions };
}

/**
 * Syncs Phase 4 tiered 3D equipment meshes across all 6 player rig sockets
 * while preserving 100% compatibility with ArticulatedPlayerRig contracts
 * (socket names, signature caching, 2H shield hiding, head appearance restore,
 * cape vertex animation, and hand grip posing).
 */
export function syncSculptedPlayerEquipment(
  rig: ArticulatedPlayerRig,
  equipment: EquipmentState
): void {
  const weaponId = equipment.weapon?.itemId ?? null;
  const weaponDef = weaponId ? getItemDef(weaponId) : undefined;
  const isTwoHanded = Boolean(weaponDef?.twoHanded);
  const shieldId = isTwoHanded ? null : (equipment.shield?.itemId ?? null);
  const headId = equipment.head?.itemId ?? null;
  const bodyId = equipment.body?.itemId ?? null;
  const legsId = equipment.legs?.itemId ?? null;
  const capeId = equipment.cape?.itemId ?? null;

  const sigs = rig.equipmentSignatures;

  // 1) Weapon (swordGroup & staffGroup in rightHandSocket; bowGroup in off-hand leftHandSocket)
  const weaponSig = weaponId ?? '';
  if (sigs.weapon !== weaponSig) {
    sigs.weapon = weaponSig;
    clearAndDisposeSocket(rig.swordGroup);
    clearAndDisposeSocket(rig.bowGroup);
    clearAndDisposeSocket(rig.staffGroup);
    rig.swordGroup.visible = false;
    rig.bowGroup.visible = false;
    rig.staffGroup.visible = false;
    rig.staffOrb = null;
    rig.nockedArrow = null;
    rig.bowGroup.userData.bowString = undefined;
    rig.staffGroup.userData.castCharge = undefined;

    if (weaponId) {
      const kind = getWeaponAnimKind(equipment);
      const category = classifyEquippedWeapon(weaponId, weaponDef?.attackCategory, isTwoHanded);
      const tierKey = resolveGearTier(weaponId).key;
      rig.root.userData.equippedWeaponMeta = {
        itemId: weaponId,
        category,
        tier: tierKey
      } satisfies EquippedWeaponMeta;

      if (kind === 'bow') {
        const built = buildTieredBowGroup(weaponId, weaponDef);
        const isLongbow = weaponId.includes('longbow');
        const arcZ = isLongbow ? 0.23 : 0.19;
        // Override baked shoulder offset so leather bow grip sits dead-center inside left fist
        built.group.position.set(0, 0, -arcZ);
        built.group.rotation.set(0, 0, 0);
        // Seat nocked arrow horizontally on the arrow shelf above the left hand grip, pointing +Z
        built.nockedArrow.position.set(0, BOW_NOCK_Y, 0);
        built.nockedArrow.rotation.set(0, 0, 0);
        rig.bowGroup.position.set(0, 0, 0.01);
        rig.bowGroup.rotation.set(0, 0, 0);
        rig.bowGroup.add(built.group);
        rig.bowGroup.userData.bowString = setupDynamicBowString(built.group, weaponId);
        rig.nockedArrow = built.nockedArrow;
        rig.bowGroup.visible = true;
      } else if (kind === 'staff') {
        const built = buildTieredStaffGroup(weaponId, weaponDef);
        // Upright casting stance: seated forward in palm so shaft clears forearm bracer & crystal rides skyward
        rig.staffGroup.position.set(0.02, 0, 0.055);
        rig.staffGroup.rotation.set(-0.04, 0, 0);
        built.group.position.set(0, -0.22, 0);
        built.group.rotation.set(0, 0, 0);
        const castCharge = createStaffCastCharge(
          built.orb.position,
          resolveDefaultStaffChargeColor(weaponId)
        );
        built.group.add(castCharge.group);
        rig.staffGroup.userData.castCharge = castCharge;
        rig.staffGroup.add(built.group);
        rig.staffOrb = built.orb;
        rig.staffGroup.visible = true;
      } else {
        const built = createTieredWeaponMesh(weaponId, weaponDef);
        built.rotation.set(0, 0, 0);
        built.position.set(0, 0, 0.02);
        rig.swordGroup.position.set(0, 0, 0);

        if (category === 'dagger') {
          // Local grip [-0.09..+0.09], guard +0.095 -> shift +0.05 so palm wraps grip & guard clears fingers
          rig.swordGroup.rotation.set(0.55, 0.05, 0);
          built.position.set(0, 0.05, 0.02);
        } else if (category === 'scimitar') {
          // Local grip [-0.11..+0.11], cross +0.10, knuckle guard +0.02 -> rotate -90° Y so edge faces +Z, shift +0.06
          built.rotation.set(0, -Math.PI / 2, 0);
          rig.swordGroup.rotation.set(0.48, 0.0, 0);
          built.position.set(0, 0.06, 0.02);
        } else if (category === 'axe') {
          // Local haft [-0.14..+0.70], collar +0.64..+0.66 -> rotate -90° Y for +Z chop plane;
          // lower -0.04 & ease pitch to 0.18 so haft tail protrudes cleanly below fist while collar stays +0.60 ahead
          built.rotation.set(0, -Math.PI / 2, 0);
          rig.swordGroup.rotation.set(0.18, 0.0, 0);
          built.position.set(0, -0.04, 0.02);
        } else if (category === 'two_hand') {
          // Greatsword grip [-0.23..+0.11], swept guard +0.11 -> shift +0.10 for clean guard clearance & 2H room
          rig.swordGroup.rotation.set(0.28, 0.06, 0);
          built.position.set(0, 0.1, 0.02);
        } else if (category === 'warhammer' || category === 'mace') {
          // Mace/warhammer fallback sword mesh grip [-0.14..+0.09], guard +0.10 -> shift +0.09
          rig.swordGroup.rotation.set(0.28, 0.06, 0);
          built.position.set(0, 0.09, 0.02);
        } else {
          // Classic sword grip [-0.14..+0.09], guard +0.10 (swept bottom +0.05 on r6) -> shift +0.075
          rig.swordGroup.rotation.set(0.46, 0.08, 0);
          built.position.set(0, 0.075, 0.02);
        }

        rig.swordGroup.add(built);
        rig.swordGroup.visible = true;
      }
    } else {
      rig.root.userData.equippedWeaponMeta = {
        itemId: null,
        category: 'unarmed',
        tier: 'none'
      } satisfies EquippedWeaponMeta;
    }
  }
  rig.equippedWeaponKind = getWeaponAnimKind(equipment);

  // 2) Shield (leftHandSocket) — automatically hidden when 2H weapon is equipped
  const shieldSig = shieldId ?? '';
  if (sigs.shield !== shieldSig) {
    sigs.shield = shieldSig;
    clearAndDisposeSocket(rig.shieldGroup);
    rig.shieldGroup.visible = false;
    if (shieldId) {
      const shieldDef = getItemDef(shieldId);
      const builtShield = createTieredShieldMesh(shieldId, shieldDef);
      // Override baked shoulder offset so shield mounts cleanly on outer left forearm/hand
      // with heraldic +Z front face pointing forward & outward-left (never sideways/backward).
      builtShield.position.set(-0.075, 0.11, 0.055);
      builtShield.rotation.set(-0.05, -0.42, 0.04);
      rig.shieldGroup.add(builtShield);
      rig.shieldGroup.visible = true;
    }
  }

  // 3) Head (headSocket inside helmGroup) — hides hair, hood & cosmetic helm when equipped
  const headSig = headId ?? '';
  if (sigs.head !== headSig) {
    sigs.head = headSig;
    clearAndDisposeSocket(rig.headSocket);
    const cosmeticHelm = rig.helmGroup.getObjectByName('knightHelmCosmetic');
    if (headId) {
      const headDef = getItemDef(headId);
      rig.headSocket.add(createTieredArmorMesh('head', headId, headDef));
      rig.helmGroup.visible = true;
      rig.hoodGroup.visible = false;
      rig.hairGroup.visible = false;
      rig.templeLocksGroup.visible = false;
      if (cosmeticHelm) cosmeticHelm.visible = false;
    } else {
      rig.helmGroup.visible = rig.preferredHeadgear === 'helm';
      rig.hoodGroup.visible = rig.preferredHeadgear === 'hood';
      rig.hairGroup.visible = rig.preferredHeadgear === 'hair';
      rig.templeLocksGroup.visible = rig.preferredHeadgear === 'hood';
      if (cosmeticHelm) cosmeticHelm.visible = rig.preferredHeadgear === 'helm';
    }
  }

  // 4) Body (torsoSocket)
  const bodySig = bodyId ?? '';
  if (sigs.body !== bodySig) {
    sigs.body = bodySig;
    clearAndDisposeSocket(rig.torsoSocket);
    if (bodyId) {
      const bodyDef = getItemDef(bodyId);
      rig.torsoSocket.add(createTieredArmorMesh('body', bodyId, bodyDef));
    }
  }

  // 5) Legs (legsSocket + left/right leg armor overlays)
  const legsSig = legsId ?? '';
  if (sigs.legs !== legsSig) {
    sigs.legs = legsSig;
    clearAndDisposeSocket(rig.legsSocket);
    clearAndDisposeSocket(rig.leftLegArmorGroup);
    clearAndDisposeSocket(rig.rightLegArmorGroup);
    if (legsId) {
      const legsDef = getItemDef(legsId);
      const built = createTieredLegsArmorGroups(legsId, legsDef);
      rig.legsSocket.add(built.waistGroup);
      rig.leftLegArmorGroup.add(built.leftLegGroup);
      rig.rightLegArmorGroup.add(built.rightLegGroup);
    }
  }

  // 6) Cape (capeSocket)
  const capeSig = capeId ?? '';
  if (sigs.cape !== capeSig) {
    sigs.cape = capeSig;
    clearAndDisposeSocket(rig.capeSocket);
    rig.capeMesh = null;
    rig.capeBasePositions = null;
    if (capeId) {
      const built = buildSculptedCapeGroup(capeId, `#${rig.capeMat.color.getHexString()}`);
      rig.capeSocket.add(built.group);
      rig.capeMesh = built.capeMesh;
      rig.capeBasePositions = built.basePositions;
    }
  }

  // Pose hands cleanly: right hand grips melee weapons & staves; left hand grips bow & shield
  const wKind = rig.equippedWeaponKind;
  setRigHandPose(rig.rightHand, wKind === 'melee' || wKind === 'staff' ? 'fist' : 'relaxed');
  setRigHandPose(rig.leftHand, wKind === 'bow' || rig.shieldGroup.visible ? 'fist' : 'relaxed');
}

// ============================================================================
// Lightweight GLTFLoader (.glb) Override Hook with Automatic Procedural Fallback
// ============================================================================

export interface GlbLoaderLike {
  loadAsync: (url: string) => Promise<{ scene: THREE.Object3D }>;
}

export interface GlbLoadOptions {
  /** Optional loader factory for testing or custom DRACO/KTX2 setups. */
  loaderFactory?: () => GlbLoaderLike;
  /** Optional hook run after a `.glb` scene loads (shadows, scale, shader tweaks). */
  onLoaded?: (model: THREE.Object3D) => void;
  /** Whether to auto-apply shadow flags & Twilight shader to loaded `.glb` meshes. */
  applyTwilight?: boolean;
}

export interface GlbLoadResult {
  object: THREE.Object3D;
  source: 'glb' | 'procedural';
  error?: unknown;
}

const glbModelOverrides = new Map<string, string>();

/** Registers a `.glb` override URL for a character key (`'player'`, NPC id, or enemy id). */
export function registerGlbModelOverride(key: string, url: string): void {
  const cleanKey = key.trim();
  const cleanUrl = url.trim();
  if (!cleanKey || !cleanUrl) return;
  glbModelOverrides.set(cleanKey, cleanUrl);
}

/** Returns the registered `.glb` override URL for `key`, if any. */
export function getGlbModelOverride(key: string): string | undefined {
  return glbModelOverrides.get(key);
}

/** Clears all registered `.glb` model overrides (useful for tests & teardown). */
export function clearGlbModelOverrides(): void {
  glbModelOverrides.clear();
}

function defaultGlbLoaderFactory(): GlbLoaderLike {
  return new GLTFLoader() as unknown as GlbLoaderLike;
}

/**
 * Loads a `.glb` model via `GLTFLoader.loadAsync(url)` and falls back cleanly
 * to `fallbackFactory()` with zero unhandled rejections if loading is unavailable
 * (e.g. jsdom) or fails (404 / corrupt / network error).
 */
export async function loadGlbModelWithFallback(
  url: string | null | undefined,
  fallbackFactory: () => THREE.Object3D,
  options: GlbLoadOptions = {}
): Promise<GlbLoadResult> {
  if (!url || !url.trim()) {
    return { object: fallbackFactory(), source: 'procedural' };
  }
  // When using the real GLTFLoader in headless environments without fetch, fall back quietly.
  if (!options.loaderFactory && typeof fetch !== 'function') {
    return { object: fallbackFactory(), source: 'procedural' };
  }

  try {
    const loader = (options.loaderFactory ?? defaultGlbLoaderFactory)();
    const gltf = await loader.loadAsync(url);
    if (!gltf || !gltf.scene) {
      return { object: fallbackFactory(), source: 'procedural' };
    }
    const model = gltf.scene;
    model.userData.glbUrl = url;
    model.userData.modelSource = 'glb';
    applyShadowRecursive(model);
    if (options.applyTwilight !== false) {
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              applyTwilightShader(m, { rimStrength: 0.28, shadowStrength: 0.3, celSpecular: 0.06 });
            }
          }
        }
      });
    }
    options.onLoaded?.(model);
    return { object: model, source: 'glb' };
  } catch (err) {
    return { object: fallbackFactory(), source: 'procedural', error: err };
  }
}

/**
 * Opt-in helper to swap a character rig's procedural visuals with a registered
 * `.glb` override when present. Returns `false` immediately (zero startup cost)
 * when no override is registered for `key`.
 */
export async function applyGlbOverrideIfRegistered(
  targetGroup: THREE.Group,
  key: string,
  options: GlbLoadOptions = {}
): Promise<boolean> {
  const url = getGlbModelOverride(key);
  if (!url) return false;
  const placeholder = new THREE.Group();
  const result = await loadGlbModelWithFallback(url, () => placeholder, options);
  if (result.source !== 'glb') return false;

  // Hide existing procedural meshes (keeping sockets/contact shadows intact) and attach override.
  const existingOverride = targetGroup.getObjectByName('glbOverrideModel');
  if (existingOverride) {
    disposeObject3D(existingOverride, true);
    targetGroup.remove(existingOverride);
  }
  for (const child of targetGroup.children) {
    if (child.userData?.isContactShadow) continue;
    child.visible = false;
  }
  result.object.name = 'glbOverrideModel';
  targetGroup.add(result.object);
  targetGroup.userData.modelSource = 'glb';
  targetGroup.userData.glbOverrideKey = key;
  return true;
}

