import * as THREE from 'three';
import { getItemDef } from '../engine/items';
import { DEFAULT_CHARACTER_APPEARANCE } from '../engine/state';
import {
  CharacterAppearance,
  CombatStyle,
  EnemyDef,
  EquipmentState,
  Gender,
  HairStyle
} from '../engine/types';
import { ProceduralTextureLibrary } from './ProceduralTextures';
import { applyTwilightShader, createContactShadowDisc } from './TwilightShader';

export type WeaponAnimKind = 'melee' | 'bow' | 'staff' | 'unarmed';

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
  rightHandSocket: THREE.Group;
  leftHandSocket: THREE.Group;
  rightHand: THREE.Group;
  leftHand: THREE.Group;
  headSocket: THREE.Group;
  torsoSocket: THREE.Group;
  legsSocket: THREE.Group;
  capeSocket: THREE.Group;
  leftLegArmorGroup: THREE.Group;
  rightLegArmorGroup: THREE.Group;
  templeLocksGroup: THREE.Group;
  swordGroup: THREE.Group;
  bowGroup: THREE.Group;
  staffGroup: THREE.Group;
  staffOrb: THREE.Mesh | null;
  nockedArrow: THREE.Object3D | null;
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
  capeMesh: THREE.Mesh | null;
  capeBasePositions: Float32Array | null;
  hoodLiningMat?: THREE.MeshStandardMaterial;
  preferredHeadgear: CharacterAppearance['headgear'];
  gender: Gender;
  equippedWeaponKind: WeaponAnimKind | null;
  equipmentSignatures: {
    weapon: string;
    shield: string;
    head: string;
    body: string;
    legs: string;
    cape: string;
  };
  /** Proportional override meshes applied by applyPlayerAppearance for the selected gender. */
  tunicMesh: THREE.Mesh;
  chinMesh: THREE.Mesh;
  eyeLids: THREE.Mesh[];
}

export interface PlayerAnimOptions {
  dt: number;
  time: number;
  isWalking: boolean;
  walkPhase: number;
  combatStyle: CombatStyle;
  attackPulse: number;
  gatherPulse: number;
  equippedWeaponKind?: WeaponAnimKind;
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

export function setShadow(obj: THREE.Object3D, cast = true, receive = true): void {
  if (obj instanceof THREE.Mesh) {
    obj.castShadow = cast;
    obj.receiveShadow = receive;
  }
}

export function applyShadowRecursive(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && !child.userData.isHitVolume && !child.userData.isContactShadow) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function makeHitCylinder(radius: number, height: number): THREE.Mesh {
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

export function actorMat(
  params: THREE.MeshStandardMaterialParameters,
  rimStrength = 0.3,
  shadowStrength = 0.34,
  celSpecular = 0.06
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ ...params, flatShading: false });
  applyTwilightShader(mat, { rimStrength, shadowStrength, celSpecular });
  return mat;
}

export function fabricMaps(textures: ProceduralTextureLibrary): Partial<THREE.MeshStandardMaterialParameters> {
  const fab = textures.get('fabric');
  return {
    ...(fab.map ? { map: fab.map } : {}),
    ...(fab.normalMap ? { normalMap: fab.normalMap, normalScale: new THREE.Vector2(0.2, 0.2) } : {}),
    ...(fab.bumpMap ? { bumpMap: fab.bumpMap, bumpScale: 0.015 } : {}),
    ...(fab.roughnessMap ? { roughnessMap: fab.roughnessMap } : {})
  };
}

export function woodMaps(textures: ProceduralTextureLibrary, key: 'timber' | 'bark' = 'timber'): Partial<THREE.MeshStandardMaterialParameters> {
  const tex = textures.get(key);
  return {
    ...(tex.map ? { map: tex.map } : {}),
    ...(tex.normalMap ? { normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) } : {}),
    ...(tex.bumpMap ? { bumpMap: tex.bumpMap, bumpScale: 0.025 } : {}),
    ...(tex.roughnessMap ? { roughnessMap: tex.roughnessMap } : {})
  };
}

export function cowMaps(
  textures: ProceduralTextureLibrary,
  key: 'cow' | 'cowAccent'
): Partial<THREE.MeshStandardMaterialParameters> {
  const tex = textures.get(key);
  return {
    ...(tex.map ? { map: tex.map } : {}),
    ...(tex.normalMap ? { normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) } : {}),
    ...(tex.bumpMap ? { bumpMap: tex.bumpMap, bumpScale: 0.012 } : {}),
    ...(tex.roughnessMap ? { roughnessMap: tex.roughnessMap } : {})
  };
}

export function createSculptedHeadGeometry(radialSegs = 20): THREE.LatheGeometry {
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

export function createTaperedHairLockGeo(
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

const HEAD_PROFILE_STATIONS: ReadonlyArray<[number, number]> = [
  [0.02, 0.0],
  [0.032, 0.068],
  [0.072, 0.118],
  [0.132, 0.156],
  [0.198, 0.178],
  [0.265, 0.188],
  [0.332, 0.18],
  [0.388, 0.145],
  [0.422, 0.088],
  [0.435, 0.0]
];

function headRadiusAtY(y: number): number {
  const clamped = Math.max(0.02, Math.min(0.435, y));
  for (let i = 0; i < HEAD_PROFILE_STATIONS.length - 1; i++) {
    const [y0, r0] = HEAD_PROFILE_STATIONS[i];
    const [y1, r1] = HEAD_PROFILE_STATIONS[i + 1];
    if (clamped >= y0 && clamped <= y1) {
      const t = (clamped - y0) / Math.max(1e-6, y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return 0;
}

/**
 * Exact surface point on the sculpted player head (headPivot local coordinates),
 * matching createSculptedHeadGeometry's lathe profile and jaw/width/depth scaling.
 * azimuth: 0 = front (+Z), +PI/2 = right (+X), -PI/2 = left (-X), PI = back (-Z).
 */
export function skullSurfacePoint(y: number, azimuth: number, offset = 0): THREE.Vector3 {
  const r = headRadiusAtY(y);
  const jawT = Math.max(0, 1 - (y - 0.02) / 0.16);
  const widthScale = 0.94 - jawT * 0.14;
  const sinA = Math.sin(azimuth);
  const cosA = Math.cos(azimuth);
  const zScale = 1.04 * (cosA >= 0 ? 1 + jawT * 0.14 : 1 - jawT * 0.08);
  const x = sinA * (r * widthScale + offset);
  const z = cosA * (r * zScale + offset);
  return new THREE.Vector3(x, y, z);
}

export interface HairStrandOptions {
  width: number;
  thickness: number;
  tubularSegs?: number;
  radialSegs?: number;
  ridgeAmp?: number;
  twist?: number;
  rootScale?: number;
  peakT?: number;
  tipScale?: number;
}

/**
 * Builds a curved, tapered, subtly ridged 3D hair strand ribbon along a
 * Catmull-Rom curve with parallel-transport frames and outward-facing end caps.
 * Guarantees outward winding and finite vertices with zero twist singularities.
 */
export function createSculptedHairStrandGeo(
  points: THREE.Vector3[],
  opts: HairStrandOptions
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const tubularSegs = opts.tubularSegs ?? 12;
  const radialSegs = opts.radialSegs ?? 10;
  const ridgeAmp = opts.ridgeAmp ?? 0.1;
  const twistTotal = opts.twist ?? 0;
  const rootScale = opts.rootScale ?? 0.72;
  const peakT = opts.peakT ?? 0.24;
  const tipScale = opts.tipScale ?? 0.06;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(1, 0, 0);
  const prevNormal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const rotSide = new THREE.Vector3();
  const rotNormal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    if (tangent.lengthSq() < 1e-8) {
      tangent.set(0, -1, 0);
    } else {
      tangent.normalize();
    }

    if (i === 0) {
      const ref = Math.abs(tangent.dot(worldUp)) > 0.9 ? fallbackUp : worldUp;
      side.crossVectors(tangent, ref).normalize();
      normal.crossVectors(side, tangent).normalize();
      prevNormal.copy(normal);
    } else {
      normal.copy(prevNormal);
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-6) {
        const ref = Math.abs(tangent.dot(worldUp)) > 0.9 ? fallbackUp : worldUp;
        side.crossVectors(tangent, ref).normalize();
        normal.crossVectors(side, tangent).normalize();
      } else {
        normal.normalize();
        side.crossVectors(tangent, normal).normalize();
      }
      prevNormal.copy(normal);
    }

    const tw = twistTotal * t;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    rotSide.copy(side).multiplyScalar(ct).addScaledVector(normal, st);
    rotNormal.copy(normal).multiplyScalar(ct).addScaledVector(side, -st);

    // Smooth root -> peak swell -> crisp tapered tip
    const taper =
      t < peakT
        ? rootScale + (1 - rootScale) * Math.sin((t / Math.max(0.01, peakT)) * (Math.PI / 2))
        : tipScale + (1 - tipScale) * Math.pow(Math.max(0, 1 - (t - peakT) / Math.max(0.01, 1 - peakT)), 0.72);
    const hw = opts.width * 0.5 * taper;
    const ht = opts.thickness * 0.5 * taper;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Subtle painted multi-strand groove ridges along the rounded outer face
      const ridge = 1 + ridgeAmp * (Math.cos(ang * 3) * 0.55 + (sa > 0 ? 0.35 : -0.2));
      const flatInner = sa < 0 ? 0.8 : 1.08;
      const sx = ca * hw * ridge;
      const ny = sa * ht * flatInner * ridge;
      positions.push(
        p.x + rotSide.x * sx + rotNormal.x * ny,
        p.y + rotSide.y * sx + rotNormal.y * ny,
        p.z + rotSide.z * sx + rotNormal.z * ny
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

  // Outward-facing start and end caps (matches createVariableTubeGeo verified winding)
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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a continuous sculpted woven hair braid draping cleanly over the shoulder with intertwined helical plait strands and cuff tassel. */
function createSculptedBraidGroup(
  side: -1 | 1,
  hairMat: THREE.Material,
  tieMat: THREE.Material,
  beadMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.148, 0.255, -0.055),
    new THREE.Vector3(side * 0.174, 0.16, 0.042),
    new THREE.Vector3(side * 0.158, 0.055, 0.104),
    new THREE.Vector3(side * 0.142, -0.055, 0.135),
    new THREE.Vector3(side * 0.132, -0.17, 0.142)
  ]);

  const braidPts = spine.getPoints(16);
  // Solid subtly ridged core preventing any gaps or pinched necks between plait weaves
  g.add(
    new THREE.Mesh(
      createSculptedHairStrandGeo(braidPts, {
        width: 0.068,
        thickness: 0.048,
        tubularSegs: 18,
        radialSegs: 10,
        ridgeAmp: 0.16,
        twist: side * 2.2,
        rootScale: 1.0,
        peakT: 0.08,
        tipScale: 0.62
      }),
      hairMat
    )
  );

  // Two thick counter-wound helical plait strands creating a continuous woven braid silhouette
  const worldUp = new THREE.Vector3(0, 1, 0);
  const sideVec = new THREE.Vector3();
  const normVec = new THREE.Vector3();
  for (const phase of [0, Math.PI]) {
    const helixPts: THREE.Vector3[] = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 0.86;
      const p = spine.getPointAt(t);
      const tan = spine.getTangentAt(t).normalize();
      sideVec.crossVectors(tan, worldUp);
      if (sideVec.lengthSq() < 1e-4) sideVec.set(1, 0, 0);
      sideVec.normalize();
      normVec.crossVectors(sideVec, tan).normalize();

      const scale = 1 - t * 0.3;
      const ang = phase + t * Math.PI * 5.2 * side;
      const offX = Math.cos(ang) * 0.02 * scale;
      const offY = Math.sin(ang) * 0.015 * scale;
      helixPts.push(p.clone().addScaledVector(sideVec, offX).addScaledVector(normVec, offY));
    }
    g.add(
      new THREE.Mesh(
        createSculptedHairStrandGeo(helixPts, {
          width: 0.046,
          thickness: 0.032,
          tubularSegs: 22,
          radialSegs: 8,
          ridgeAmp: 0.12,
          rootScale: 0.94,
          peakT: 0.12,
          tipScale: 0.68
        }),
        hairMat
      )
    );
  }

  // Sculpted tied cuff and accent bead near bottom of braid
  const tiePos = spine.getPointAt(0.84);
  const tieTan = spine.getTangentAt(0.84).normalize();
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.01, 8, 16), tieMat);
  cuff.position.copy(tiePos);
  cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tieTan);
  const bead = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), beadMat);
  bead.position.copy(tiePos).add(new THREE.Vector3(0, 0, 0.025));
  g.add(cuff, bead);

  // Soft tapered tassel tip strands
  const end = spine.getPointAt(0.85);
  for (const [dx, dz, len] of [
    [-0.018, 0.006, 0.095],
    [0.0, 0.01, 0.115],
    [0.018, -0.004, 0.09]
  ]) {
    g.add(
      new THREE.Mesh(
        createSculptedHairStrandGeo(
          [
            new THREE.Vector3(end.x, end.y, end.z),
            new THREE.Vector3(end.x + dx * 0.8, end.y - len * 0.52, end.z + dz),
            new THREE.Vector3(end.x + dx * 1.45, end.y - len, end.z + dz * 1.2)
          ],
          { width: 0.03, thickness: 0.024, tubularSegs: 6, radialSegs: 8, rootScale: 0.86, tipScale: 0.08 }
        ),
        hairMat
      )
    );
  }
  return g;
}

/**
 * Builds a recessed hair-colored inner contour under-layer matching the sculpted
 * skull profile strictly underneath the outer 3D strand ribbons so zero pale
 * scalp skin ever peeks between strands from front, temple, crown, or rear views.
 */
function addHairUnderLayer(
  parent: THREE.Group,
  hairMat: THREE.Material,
  opts: { frontY?: number; templeY?: number; napeY?: number; offset?: number } = {}
): void {
  const frontY = opts.frontY ?? 0.305;
  const templeY = opts.templeY ?? 0.215;
  const napeY = opts.napeY ?? 0.115;
  const baseOff = opts.offset ?? 0.011;
  const azSegs = 28;
  const rowSegs = 7;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rowSegs; i++) {
    const v = i / rowSegs;
    for (let j = 0; j <= azSegs; j++) {
      const u = j / azSegs;
      const az = u * Math.PI * 2;
      const absAz = Math.abs(Math.atan2(Math.sin(az), Math.cos(az)));
      let rimY: number;
      if (absAz < 0.78) {
        const t = absAz / 0.78;
        rimY = frontY + (templeY - frontY) * (t * t * (3 - 2 * t));
      } else {
        const t = (absAz - 0.78) / (Math.PI - 0.78);
        rimY = templeY + (napeY - templeY) * (t * t * (3 - 2 * t));
      }
      const y = rimY + (0.438 - rimY) * v;
      const off = baseOff * (0.7 + 0.3 * Math.sin(v * Math.PI * 0.65));
      const p = v >= 0.999 ? new THREE.Vector3(0, 0.442, 0) : skullSurfacePoint(y, az, off);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = azSegs + 1;
  for (let i = 0; i < rowSegs; i++) {
    for (let j = 0; j < azSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, d);
      if (i < rowSegs - 1) {
        indices.push(b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const under = new THREE.Mesh(geo, hairMat);
  under.name = 'hairUnderLayer';
  parent.add(under);
}

/**
 * Builds all 9 sculpted, multi-layered 3D hairstyles with overlapping directional
 * crown ribbons over a recessed hairline under-layer, tapered bangs/fringe, cheek-framing
 * temple side-locks, and distinct Twilight Princess / FFX silhouettes.
 */
export function buildSculptedHairStyles(
  hairMat: THREE.Material,
  goldMat: THREE.Material,
  leatherMat: THREE.Material,
  crystalMat: THREE.Material
): Record<HairStyle, THREE.Group> {
  const addStrand = (
    parent: THREE.Group,
    pts: THREE.Vector3[],
    width: number,
    thickness: number,
    extra: Partial<HairStrandOptions> = {}
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      createSculptedHairStrandGeo(pts, { width, thickness, ...extra }),
      hairMat
    );
    parent.add(mesh);
    return mesh;
  };

  /**
   * Builds a dense, organic layered crown mass covering the skull from the part/apex
   * radially down to temples and nape with overlapping sculpted thick strand ribbons.
   */
  const addCrownLayers = (
    parent: THREE.Group,
    opts: {
      count?: number;
      partX?: number;
      partY?: number;
      partZ?: number;
      endY?: number;
      frontEndY?: number;
      backEndY?: number;
      lift?: number;
      offset?: number;
      width?: number;
      thickness?: number;
      sweepAz?: number;
      underFrontY?: number;
      underTempleY?: number;
      underNapeY?: number;
    } = {}
  ): void => {
    const count = opts.count ?? 18;
    const partX = opts.partX ?? 0;
    const partY = opts.partY ?? 0.45;
    const partZ = opts.partZ ?? -0.008;
    const lift = opts.lift ?? 0.018;
    const off = opts.offset ?? 0.024;
    const w = opts.width ?? 0.132;
    const th = opts.thickness ?? 0.05;
    const sweepAz = opts.sweepAz ?? 0;

    // Recessed hair under-layer beneath sculpted ribbons so zero pale scalp shows
    addHairUnderLayer(parent, hairMat, {
      frontY: opts.underFrontY ?? 0.3,
      templeY: opts.underTempleY ?? 0.215,
      napeY: opts.underNapeY ?? 0.115,
      offset: 0.011
    });

    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2;
      const frontFactor = Math.max(0, Math.cos(az));
      const backFactor = Math.max(0, -Math.cos(az));
      const targetY =
        frontFactor > 0.55
          ? (opts.frontEndY ?? 0.298)
          : backFactor > 0.35
            ? (opts.backEndY ?? 0.11)
            : (opts.endY ?? 0.205);

      const sideSign = Math.sin(az) >= 0 ? 1 : -1;
      const azMid = az + sweepAz * (1 - frontFactor * 0.5) * 0.45 * sideSign;
      const azEnd = az + sweepAz * (0.4 + backFactor * 0.6) * sideSign;

      const rootPt = new THREE.Vector3(
        partX + Math.sin(az) * 0.028,
        partY,
        partZ + Math.cos(az) * 0.028
      );
      const upperPt = skullSurfacePoint(0.398, az + sweepAz * 0.12 * sideSign, off + lift * 0.9);
      const midPt = skullSurfacePoint(
        0.398 * 0.46 + targetY * 0.54,
        azMid,
        off + lift * (0.4 + frontFactor * 0.35)
      );
      const endPt = skullSurfacePoint(targetY, azEnd, off * 0.78);
      addStrand(parent, [rootPt, upperPt, midPt, endPt], w, th, {
        tubularSegs: 10,
        radialSegs: 8,
        ridgeAmp: 0.12,
        rootScale: 0.96,
        peakT: 0.32,
        tipScale: backFactor > 0.3 ? 0.62 : 0.46
      });
    }

    // Overlapping crown seal tufts closing the exact whorl/part apex from top-down camera views
    const apexFront = new THREE.Vector3(partX, partY + 0.008, partZ + 0.072);
    const apexBack = new THREE.Vector3(partX, partY + 0.006, partZ - 0.088);
    addStrand(
      parent,
      [
        apexBack,
        new THREE.Vector3(partX - 0.024, partY + 0.016, partZ - 0.008),
        apexFront
      ],
      0.118,
      0.044,
      { tubularSegs: 8, radialSegs: 8, rootScale: 0.78, peakT: 0.5, tipScale: 0.5 }
    );
    addStrand(
      parent,
      [
        apexBack,
        new THREE.Vector3(partX + 0.024, partY + 0.016, partZ - 0.008),
        apexFront
      ],
      0.118,
      0.044,
      { tubularSegs: 8, radialSegs: 8, rootScale: 0.78, peakT: 0.5, tipScale: 0.5 }
    );
  };

  /** Adds a strand defined in intuitive skull-surface (y, azimuth, outwardOffset) stations. */
  const addSkullStrand = (
    parent: THREE.Group,
    stations: ReadonlyArray<[number, number, number]>,
    width: number,
    thickness: number,
    extra: Partial<HairStrandOptions> = {}
  ): THREE.Mesh =>
    addStrand(
      parent,
      stations.map(([y, az, off]) => skullSurfacePoint(y, az, off)),
      width,
      thickness,
      extra
    );

  // ── 1. SWEPT HERO (classic Link / Tidus layered swept bangs & dynamic back waves) ──
  const hairSwept = new THREE.Group();
  hairSwept.name = 'hair_swept';
  addCrownLayers(hairSwept, {
    count: 18,
    partX: -0.012,
    partY: 0.45,
    frontEndY: 0.298,
    endY: 0.205,
    backEndY: 0.105,
    lift: 0.022,
    offset: 0.024,
    width: 0.132,
    thickness: 0.048,
    sweepAz: 0.22
  });
  // Sculpted matte brow circlet seated cleanly outside hair ribbons (zero clipping)
  const sweptBandPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const az = (i / 28) * Math.PI * 2;
    sweptBandPts.push(skullSurfacePoint(0.34 + Math.cos(az) * 0.008, az, 0.056));
  }
  const sweptBand = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sweptBandPts, true), 32, 0.011, 8, true),
    goldMat
  );
  hairSwept.add(sweptBand);
  // Swept diagonal fringe bangs framing brow without blocking eyes
  addSkullStrand(hairSwept, [[0.435, -0.06, 0.028], [0.365, -0.22, 0.042], [0.276, -0.44, 0.036]], 0.088, 0.036, { ridgeAmp: 0.14 });
  addSkullStrand(hairSwept, [[0.44, 0.02, 0.032], [0.37, 0.2, 0.044], [0.274, 0.45, 0.038]], 0.09, 0.036, { ridgeAmp: 0.14 });
  addSkullStrand(hairSwept, [[0.438, -0.02, 0.036], [0.365, -0.06, 0.048], [0.285, -0.17, 0.04]], 0.072, 0.032, { ridgeAmp: 0.14 });
  addSkullStrand(hairSwept, [[0.425, 0.16, 0.028], [0.352, 0.34, 0.042], [0.268, 0.56, 0.036]], 0.074, 0.032);
  addSkullStrand(hairSwept, [[0.422, -0.18, 0.028], [0.348, -0.36, 0.042], [0.266, -0.58, 0.036]], 0.074, 0.032);
  // Swept-back layered cheek/temple side locks (leaving pointed ears peeking behind)
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairSwept, [[0.38, s * 0.68, 0.026], [0.27, s * 0.92, 0.032], [0.135, s * 1.02, 0.024], [0.055, s * 0.98, 0.016]], 0.072, 0.034);
    addSkullStrand(hairSwept, [[0.34, s * 1.12, 0.022], [0.23, s * 1.48, 0.034], [0.125, s * 1.88, 0.038]], 0.068, 0.032);
  }
  // Sweeping layered nape & hero tail plumes
  for (const [az0, az1, yEnd, push] of [
    [-2.52, -2.68, 0.04, 0.078],
    [-2.85, -2.95, 0.015, 0.092],
    [3.14, 3.14, 0.0, 0.105],
    [2.85, 2.95, 0.015, 0.092],
    [2.52, 2.68, 0.04, 0.078],
    [2.22, 2.38, 0.08, 0.064],
    [-2.22, -2.38, 0.08, 0.064]
  ]) {
    addSkullStrand(
      hairSwept,
      [
        [0.37, az0, 0.024],
        [0.24, (az0 + az1) * 0.5, 0.048],
        [0.12, az1, push * 0.72],
        [yEnd, az1, push]
      ],
      0.096,
      0.042
    );
  }

  // ── 2. SHAGGY WOLF (wild layered wolf-cut clumps kicking out at temples & nape) ──
  const hairShaggy = new THREE.Group();
  hairShaggy.name = 'hair_shaggy';
  addCrownLayers(hairShaggy, {
    count: 18,
    partX: 0.01,
    partY: 0.456,
    frontEndY: 0.298,
    endY: 0.205,
    backEndY: 0.105,
    lift: 0.028,
    offset: 0.026,
    width: 0.132,
    thickness: 0.05
  });
  // Choppy uneven tousled crown spikes (soft curved clumps, NOT raw triangles)
  for (const [az, liftY, reach] of [
    [-0.9, 0.495, 0.075],
    [0.85, 0.505, 0.072],
    [2.3, 0.488, 0.085],
    [-2.4, 0.492, 0.088],
    [3.05, 0.5, 0.09]
  ]) {
    addSkullStrand(
      hairShaggy,
      [
        [0.42, az, 0.018],
        [liftY, az, reach * 0.55],
        [liftY - 0.035, az, reach]
      ],
      0.074,
      0.038,
      { ridgeAmp: 0.15, tipScale: 0.07 }
    );
  }
  // Choppy wolf-cut forehead bangs
  for (const [az0, az1, yEnd, off] of [
    [-0.48, -0.58, 0.258, 0.034],
    [-0.26, -0.34, 0.278, 0.04],
    [-0.08, -0.14, 0.268, 0.044],
    [0.08, 0.04, 0.284, 0.044],
    [0.26, 0.34, 0.266, 0.04],
    [0.48, 0.58, 0.256, 0.034]
  ]) {
    addSkullStrand(
      hairShaggy,
      [[0.43, az0, 0.028], [0.355, (az0 + az1) * 0.5, off + 0.008], [yEnd, az1, off]],
      0.064,
      0.032,
      { ridgeAmp: 0.15 }
    );
  }
  // Outward-flicking layered cheek & temple wolf tufts
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairShaggy, [[0.38, s * 0.72, 0.026], [0.255, s * 0.96, 0.038], [0.14, s * 1.12, 0.056]], 0.068, 0.034);
    addSkullStrand(hairShaggy, [[0.34, s * 1.05, 0.028], [0.215, s * 1.28, 0.048], [0.105, s * 1.48, 0.072]], 0.072, 0.034);
    addSkullStrand(hairShaggy, [[0.31, s * 1.5, 0.026], [0.185, s * 1.72, 0.054], [0.065, s * 1.88, 0.088]], 0.078, 0.036);
  }
  // Wild layered wolf-cut mullet nape kicking outward at collar
  for (const az of [-2.35, -2.65, -2.92, 3.12, 2.86, 2.58, 2.3]) {
    addSkullStrand(
      hairShaggy,
      [
        [0.36, az, 0.026],
        [0.21, az, 0.056],
        [0.085, az + (az > 0 ? 0.08 : -0.08), 0.092],
        [-0.015, az + (az > 0 ? 0.14 : -0.14), 0.135]
      ],
      0.086,
      0.038,
      { ridgeAmp: 0.16, tipScale: 0.06 }
    );
  }

  // ── 3. SIDE PART (crisp asymmetric deep side part + sweeping draped bang curtain) ──
  const hairSidePart = new THREE.Group();
  hairSidePart.name = 'hair_side_part';
  addCrownLayers(hairSidePart, {
    count: 18,
    partX: 0.068,
    partY: 0.448,
    partZ: 0.01,
    frontEndY: 0.302,
    endY: 0.205,
    backEndY: 0.115,
    lift: 0.018,
    offset: 0.022,
    width: 0.13,
    thickness: 0.046,
    sweepAz: -0.16
  });
  // Long asymmetric draped curtain sweeping from deep right part across brow to left cheek
  addSkullStrand(hairSidePart, [[0.432, 0.38, 0.032], [0.375, 0.05, 0.048], [0.295, -0.3, 0.044], [0.205, -0.62, 0.032]], 0.098, 0.038, { ridgeAmp: 0.12 });
  addSkullStrand(hairSidePart, [[0.428, 0.22, 0.036], [0.368, -0.08, 0.05], [0.292, -0.38, 0.042], [0.218, -0.58, 0.03]], 0.086, 0.034);
  addSkullStrand(hairSidePart, [[0.415, 0.46, 0.028], [0.345, 0.28, 0.044], [0.282, 0.02, 0.042]], 0.078, 0.032);
  // Tucked right-side sweep behind temple (closes temple hairline gap)
  addSkullStrand(hairSidePart, [[0.412, 0.56, 0.028], [0.328, 0.78, 0.034], [0.215, 0.96, 0.028], [0.105, 1.05, 0.02]], 0.084, 0.036);
  addSkullStrand(hairSidePart, [[0.38, 0.78, 0.024], [0.26, 1.04, 0.028], [0.145, 1.24, 0.022]], 0.074, 0.032);
  // Left cheek-framing curtain locks (closes viewer's left temple hairline gap)
  addSkullStrand(hairSidePart, [[0.38, -0.64, 0.028], [0.265, -0.88, 0.032], [0.135, -0.96, 0.024], [0.06, -0.9, 0.018]], 0.082, 0.036);
  addSkullStrand(hairSidePart, [[0.405, -0.34, 0.028], [0.315, -0.68, 0.034], [0.21, -0.88, 0.028]], 0.074, 0.03);
  // Neat tapered nape waves
  for (const az of [-2.3, -2.65, -2.95, 3.05, 2.72, 2.38]) {
    addSkullStrand(
      hairSidePart,
      [
        [0.365, az, 0.022],
        [0.24, az - 0.06, 0.038],
        [0.115, az - 0.1, 0.046],
        [0.055, az - 0.08, 0.042]
      ],
      0.094,
      0.04
    );
  }

  // ── 4. CLASSIC SHORT (backward-compatible feathered textured layered cut) ──
  const hairShort = new THREE.Group();
  hairShort.name = 'hair_short';
  addCrownLayers(hairShort, {
    count: 18,
    partX: -0.01,
    partY: 0.448,
    frontEndY: 0.305,
    endY: 0.22,
    backEndY: 0.13,
    lift: 0.016,
    offset: 0.02,
    width: 0.124,
    thickness: 0.044
  });
  // Crisp short layered fringe tufts
  for (const [az0, az1, yEnd] of [
    [-0.42, -0.46, 0.285],
    [-0.2, -0.26, 0.292],
    [0.0, -0.04, 0.296],
    [0.2, 0.26, 0.29],
    [0.42, 0.46, 0.284]
  ]) {
    addSkullStrand(hairShort, [[0.425, az0, 0.024], [0.362, (az0 + az1) * 0.5, 0.036], [yEnd, az1, 0.032]], 0.064, 0.028);
  }
  // Neat short temple tapers
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairShort, [[0.36, s * 0.72, 0.02], [0.27, s * 0.88, 0.026], [0.165, s * 0.94, 0.02]], 0.058, 0.028);
    addSkullStrand(hairShort, [[0.33, s * 1.18, 0.02], [0.23, s * 1.4, 0.026], [0.145, s * 1.56, 0.022]], 0.064, 0.028);
  }
  // Feathered close-cropped nape layers
  for (const az of [-2.4, -2.75, 3.14, 2.75, 2.4]) {
    addSkullStrand(hairShort, [[0.35, az, 0.02], [0.235, az, 0.032], [0.115, az, 0.03]], 0.088, 0.036);
  }

  // ── 5. LONG FLOWING (full parted crown, soft curtain bangs, tiered shoulder cascades) ──
  const hairLong = new THREE.Group();
  hairLong.name = 'hair_long';
  addCrownLayers(hairLong, {
    count: 18,
    partX: 0,
    partY: 0.45,
    frontEndY: 0.298,
    endY: 0.19,
    backEndY: 0.095,
    lift: 0.018,
    offset: 0.022,
    width: 0.132,
    thickness: 0.048
  });
  const circletPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const az = (i / 28) * Math.PI * 2;
    circletPts.push(skullSurfacePoint(0.332 + Math.cos(az) * 0.008, az, 0.048));
  }
  const circlet = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(circletPts, true), 32, 0.011, 8, true),
    goldMat
  );
  const gemPt = skullSurfacePoint(0.34, 0, 0.06);
  const circletGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), crystalMat);
  circletGem.position.copy(gemPt);
  hairLong.add(circlet, circletGem);
  // Soft center-parted cheek-framing curtain bangs
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairLong, [[0.435, s * 0.06, 0.028], [0.355, s * 0.32, 0.042], [0.23, s * 0.68, 0.038], [0.06, s * 0.82, 0.026]], 0.076, 0.032);
    addSkullStrand(hairLong, [[0.425, s * 0.24, 0.028], [0.32, s * 0.62, 0.038], [0.16, s * 0.9, 0.034], [-0.04, s * 0.96, 0.028]], 0.082, 0.034);
    addSkullStrand(hairLong, [[0.38, s * 0.85, 0.026], [0.21, s * 1.18, 0.04], [0.0, s * 1.42, 0.046], [-0.14, s * 1.56, 0.048]], 0.088, 0.038);
  }
  // Multi-tiered flowing back cascades draping over cape/shoulders with gentle S-wave
  for (const [az, lenY, backPush, w] of [
    [-2.05, -0.15, 0.095, 0.105],
    [-2.42, -0.2, 0.125, 0.115],
    [-2.78, -0.23, 0.145, 0.12],
    [3.14, -0.25, 0.152, 0.125],
    [2.78, -0.23, 0.145, 0.12],
    [2.42, -0.2, 0.125, 0.115],
    [2.05, -0.15, 0.095, 0.105]
  ]) {
    const p0 = skullSurfacePoint(0.39, az, 0.024);
    const p1 = skullSurfacePoint(0.22, az, 0.056);
    const p2 = skullSurfacePoint(0.06, az, backPush * 0.8);
    p2.y = 0.04;
    const p3 = new THREE.Vector3(
      Math.sin(az) * (0.14 + backPush * 0.48),
      lenY * 0.6,
      Math.cos(az) * (0.2 + backPush * 0.82)
    );
    const p4 = new THREE.Vector3(
      Math.sin(az) * (0.16 + backPush * 0.52),
      lenY,
      Math.cos(az) * (0.19 + backPush * 0.9)
    );
    addStrand(hairLong, [p0, p1, p2, p3, p4], w, 0.044, { tubularSegs: 14, ridgeAmp: 0.14 });
  }

  // ── 6. HIGH PONYTAIL (brushed-up crown gathered into sculpted tie + flowing plume) ──
  const hairPonytail = new THREE.Group();
  hairPonytail.name = 'hair_ponytail';
  const tieCenter = new THREE.Vector3(0, 0.345, -0.215);
  addHairUnderLayer(hairPonytail, hairMat, { frontY: 0.305, templeY: 0.215, napeY: 0.12, offset: 0.012 });
  // Brushed-up directional crown strands converging cleanly into the high hair tie
  for (let i = 0; i < 18; i++) {
    const az = (i / 18) * Math.PI * 2;
    const startY = Math.cos(az) > 0.3 ? 0.302 : 0.145;
    const p0 = skullSurfacePoint(startY, az, 0.02);
    const p1 = skullSurfacePoint(Math.max(startY + 0.08, 0.388), az, 0.026);
    const p2 = new THREE.Vector3(
      Math.sin(az) * 0.045,
      0.39 + Math.max(0, Math.cos(az)) * 0.048,
      -0.115 + Math.cos(az) * 0.04
    );
    addStrand(hairPonytail, [p0, p1, p2, tieCenter.clone()], 0.118, 0.042, {
      tubularSegs: 10,
      radialSegs: 8,
      rootScale: 0.94,
      peakT: 0.35,
      tipScale: 0.64
    });
  }
  // Sculpted wrapped hair tie collar
  const tailCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.02, 10, 20), leatherMat);
  tailCuff.position.copy(tieCenter);
  tailCuff.rotation.x = 0.42;
  const tailTrim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 8, 20), goldMat);
  tailTrim.position.copy(tieCenter).add(new THREE.Vector3(0, 0.005, -0.006));
  tailTrim.rotation.x = 0.42;
  hairPonytail.add(tailCuff, tailTrim);
  // Wispy brow & temple side bangs closing both temple corners cleanly
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairPonytail, [[0.425, s * 0.06, 0.028], [0.352, s * 0.28, 0.042], [0.275, s * 0.48, 0.034]], 0.072, 0.03);
    addSkullStrand(hairPonytail, [[0.405, s * 0.34, 0.026], [0.32, s * 0.62, 0.034], [0.22, s * 0.84, 0.028]], 0.074, 0.03);
    addSkullStrand(hairPonytail, [[0.365, s * 0.66, 0.024], [0.255, s * 0.88, 0.032], [0.12, s * 0.96, 0.026], [0.045, s * 0.88, 0.018]], 0.068, 0.03);
  }
  // Multi-strand arched flowing ponytail plume fanning softly behind the neck
  for (const [dx, dy, dz, w, th] of [
    [0, 0.0, -0.18, 0.118, 0.056],
    [-0.055, -0.02, -0.165, 0.084, 0.042],
    [0.055, -0.02, -0.165, 0.084, 0.042],
    [-0.095, -0.05, -0.14, 0.068, 0.034],
    [0.095, -0.05, -0.14, 0.068, 0.034],
    [-0.028, 0.035, -0.175, 0.072, 0.034],
    [0.028, 0.035, -0.175, 0.072, 0.034]
  ]) {
    addStrand(
      hairPonytail,
      [
        tieCenter.clone().add(new THREE.Vector3(dx * 0.2, 0.01, -0.01)),
        tieCenter.clone().add(new THREE.Vector3(dx * 0.72, 0.055 + dy * 0.4, dz * 0.7)),
        tieCenter.clone().add(new THREE.Vector3(dx * 1.15, -0.15 + dy, dz * 1.18)),
        tieCenter.clone().add(new THREE.Vector3(dx * 1.38, -0.4 + dy, dz * 1.05))
      ],
      w,
      th,
      { tubularSegs: 14, ridgeAmp: 0.14, rootScale: 0.76, peakT: 0.28, tipScale: 0.06 }
    );
  }

  // ── 7. TWIN BRAIDS (center-parted crown + wispy split bangs + 2 sculpted braided ropes) ──
  const hairTwinBraids = new THREE.Group();
  hairTwinBraids.name = 'hair_twin_braids';
  addCrownLayers(hairTwinBraids, {
    count: 18,
    partX: 0,
    partY: 0.45,
    frontEndY: 0.298,
    endY: 0.2,
    backEndY: 0.115,
    lift: 0.016,
    offset: 0.022,
    width: 0.132,
    thickness: 0.046
  });
  // Soft split curtain bangs & temple framing strands closing brow corner gaps
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairTwinBraids, [[0.432, s * 0.05, 0.028], [0.362, s * 0.24, 0.042], [0.278, s * 0.46, 0.036]], 0.078, 0.032);
    addSkullStrand(hairTwinBraids, [[0.418, s * 0.22, 0.026], [0.335, s * 0.56, 0.038], [0.225, s * 0.84, 0.032]], 0.082, 0.032);
    addSkullStrand(hairTwinBraids, [[0.388, s * 0.48, 0.024], [0.285, s * 0.78, 0.03], [0.195, s * 0.94, 0.024]], 0.07, 0.03);
    // Twin continuous woven braided ropes draped forward over shoulders with cuff tassels
    hairTwinBraids.add(createSculptedBraidGroup(s, hairMat, leatherMat, goldMat));
  }
  // Soft tapered back nape fill so rear looks complete
  for (const az of [-2.4, -2.8, 3.14, 2.8, 2.4]) {
    addSkullStrand(hairTwinBraids, [[0.34, az, 0.02], [0.22, az, 0.032], [0.11, az, 0.028]], 0.088, 0.036);
  }

  // ── 8. TOP KNOT (swept-up strands gathered into wrapped top-bun with wooden pin & tail tuft) ──
  const hairTopKnot = new THREE.Group();
  hairTopKnot.name = 'hair_top_knot';
  const knotCenter = new THREE.Vector3(0, 0.478, -0.052);
  addHairUnderLayer(hairTopKnot, hairMat, { frontY: 0.305, templeY: 0.215, napeY: 0.125, offset: 0.012 });
  for (let i = 0; i < 18; i++) {
    const az = (i / 18) * Math.PI * 2;
    const startY = Math.cos(az) > 0.2 ? 0.3 : 0.145;
    const p0 = skullSurfacePoint(startY, az, 0.02);
    const p1 = skullSurfacePoint(Math.max(startY + 0.085, 0.39), az, 0.026);
    const p2 = knotCenter.clone().add(new THREE.Vector3(Math.sin(az) * 0.048, -0.038, Math.cos(az) * 0.048));
    addStrand(hairTopKnot, [p0, p1, p2], 0.118, 0.042, {
      tubularSegs: 10,
      radialSegs: 8,
      rootScale: 0.94,
      peakT: 0.36,
      tipScale: 0.66
    });
  }
  // Leather cord wrap around base of knot
  const knotCord = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 10, 20), leatherMat);
  knotCord.position.copy(knotCenter).add(new THREE.Vector3(0, -0.032, 0));
  knotCord.rotation.x = Math.PI / 2 - 0.18;
  hairTopKnot.add(knotCord);
  // Sculpted coiled bun built from 5 twisted loop ribbons (no bare ball!)
  for (let i = 0; i < 5; i++) {
    const a0 = (i / 5) * Math.PI * 2;
    const a1 = a0 + Math.PI * 0.85;
    addStrand(
      hairTopKnot,
      [
        knotCenter.clone().add(new THREE.Vector3(Math.cos(a0) * 0.062, -0.02, Math.sin(a0) * 0.062)),
        knotCenter.clone().add(new THREE.Vector3(Math.cos(a0 + 0.5) * 0.072, 0.045, Math.sin(a0 + 0.5) * 0.072)),
        knotCenter.clone().add(new THREE.Vector3(Math.cos(a1) * 0.045, 0.068, Math.sin(a1) * 0.045))
      ],
      0.062,
      0.04,
      { tubularSegs: 8, radialSegs: 8, twist: 0.8, rootScale: 0.85, tipScale: 0.42 }
    );
  }
  // Carved tapered wooden hairpin piercing cleanly through the knot
  const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.013, 0.24, 8), leatherMat);
  hairpin.position.copy(knotCenter).add(new THREE.Vector3(0.01, 0.01, 0.0));
  hairpin.rotation.z = Math.PI / 2 + 0.22;
  hairpin.rotation.y = 0.28;
  const pinCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), goldMat);
  pinCap.position.copy(knotCenter).add(new THREE.Vector3(-0.105, 0.036, 0.03));
  hairTopKnot.add(hairpin, pinCap);
  // Short dynamic spiky tail tuft behind knot
  for (const [dx, dy, dz] of [
    [0, 0.02, -0.14],
    [-0.045, -0.015, -0.125],
    [0.045, -0.015, -0.125],
    [0, -0.055, -0.12]
  ]) {
    addStrand(
      hairTopKnot,
      [
        knotCenter.clone().add(new THREE.Vector3(dx * 0.3, -0.01, -0.04)),
        knotCenter.clone().add(new THREE.Vector3(dx * 0.9, dy, dz * 0.72)),
        knotCenter.clone().add(new THREE.Vector3(dx * 1.25, dy - 0.055, dz))
      ],
      0.056,
      0.032,
      { ridgeAmp: 0.14, tipScale: 0.06 }
    );
  }
  // Fuller wispy flanking temple locks & soft brow framing wisps (prevents receding hairline)
  for (const s of [-1, 1] as const) {
    addSkullStrand(hairTopKnot, [[0.41, s * 0.38, 0.026], [0.295, s * 0.68, 0.034], [0.165, s * 0.86, 0.028], [0.065, s * 0.84, 0.018]], 0.068, 0.028);
    addSkullStrand(hairTopKnot, [[0.425, s * 0.08, 0.03], [0.355, s * 0.25, 0.042], [0.285, s * 0.42, 0.036]], 0.066, 0.028);
    addSkullStrand(hairTopKnot, [[0.42, s * 0.02, 0.03], [0.36, s * 0.08, 0.042], [0.298, s * 0.12, 0.036]], 0.056, 0.024);
  }

  // ── 9. WAVY CURLS (lush voluminous spiral / S-wave curl locks & coiled curl bangs) ──
  const hairWavyCurls = new THREE.Group();
  hairWavyCurls.name = 'hair_wavy_curls';
  addCrownLayers(hairWavyCurls, {
    count: 18,
    partX: -0.012,
    partY: 0.456,
    frontEndY: 0.302,
    endY: 0.205,
    backEndY: 0.115,
    lift: 0.028,
    offset: 0.028,
    width: 0.134,
    thickness: 0.052
  });
  // Soft coiled curl bangs framing forehead
  for (const [az0, sway, yEnd] of [
    [-0.48, -0.1, 0.255],
    [-0.24, 0.09, 0.272],
    [-0.02, -0.08, 0.282],
    [0.2, 0.09, 0.27],
    [0.44, -0.1, 0.256]
  ]) {
    addSkullStrand(
      hairWavyCurls,
      [
        [0.435, az0, 0.03],
        [0.378, az0 + sway, 0.052],
        [0.322, az0 - sway * 0.8, 0.046],
        [yEnd, az0 + sway * 0.6, 0.038]
      ],
      0.068,
      0.04,
      { tubularSegs: 12, twist: 1.6, ridgeAmp: 0.14 }
    );
  }
  // Lush cascading ring of spiral S-wave curl locks around temples, sides, and nape
  const curlAzimuths = [-0.78, -1.08, -1.42, -1.82, -2.22, -2.62, -2.98, 2.9, 2.52, 2.14, 1.78, 1.4, 1.06, 0.78];
  for (let i = 0; i < curlAzimuths.length; i++) {
    const az = curlAzimuths[i];
    const dir = i % 2 === 0 ? 1 : -1;
    const isBack = Math.abs(az) > 1.8;
    const dropY = isBack ? 0.015 : 0.065;
    const wave = isBack ? 0.12 : 0.09;
    addSkullStrand(
      hairWavyCurls,
      [
        [0.39, az, 0.028],
        [0.295, az + dir * wave, 0.056],
        [0.2, az - dir * wave * 0.9, 0.046],
        [0.105, az + dir * wave * 1.1, isBack ? 0.072 : 0.052],
        [dropY, az - dir * wave * 0.6, isBack ? 0.06 : 0.038]
      ],
      0.08,
      0.048,
      { tubularSegs: 14, radialSegs: 10, twist: dir * 2.2, ridgeAmp: 0.14, rootScale: 0.8, peakT: 0.3, tipScale: 0.14 }
    );
  }

  return {
    swept: hairSwept,
    shaggy: hairShaggy,
    side_part: hairSidePart,
    short: hairShort,
    long: hairLong,
    ponytail: hairPonytail,
    twin_braids: hairTwinBraids,
    top_knot: hairTopKnot,
    wavy_curls: hairWavyCurls
  };
}

/**
 * Builds a matte painterly starter Knight Helm sibling inside helmGroup
 * (outside the empty headSocket so equipped helmets replace it cleanly).
 */
export function buildStarterKnightHelm(
  steelMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'knightHelmCosmetic';
  const helmPts = [
    new THREE.Vector2(0.194, 0.215),
    new THREE.Vector2(0.222, 0.275),
    new THREE.Vector2(0.22, 0.355),
    new THREE.Vector2(0.184, 0.425),
    new THREE.Vector2(0.104, 0.47),
    new THREE.Vector2(0.0, 0.486)
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 24), steelMat);
  dome.position.set(0, 0.015, -0.01);
  dome.scale.set(0.99, 1.0, 1.04);

  const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.019, 10, 26), goldMat);
  browBand.rotation.x = Math.PI / 2 - 0.06;
  browBand.position.set(0, 0.275, -0.002);
  browBand.scale.set(1.0, 1.04, 1.0);

  const nasal = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.088, 6, 10), goldMat);
  nasal.position.set(0, 0.226, 0.214);

  const crestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.402, 0.165),
    new THREE.Vector3(0, 0.506, 0.0),
    new THREE.Vector3(0, 0.415, -0.215)
  ]);
  const crest = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 16, 0.022, 8, false), goldMat);

  g.add(dome, browBand, nasal, crest);
  for (const s of [-1, 1] as const) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), steelMat);
    cheek.scale.set(0.42, 1.04, 0.88);
    cheek.position.set(s * 0.186, 0.17, 0.02);
    cheek.rotation.z = s * 0.14;
    const cheekRim = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.009, 6, 16), goldMat);
    cheekRim.rotation.y = Math.PI / 2;
    cheekRim.position.set(s * 0.205, 0.17, 0.02);
    cheekRim.scale.set(0.86, 1.02, 1);
    g.add(cheek, cheekRim);
  }
  return g;
}

export function addSculptedFaceFeatures(
  headPivot: THREE.Group,
  skinMat: THREE.Material,
  irisHex: string,
  browHex: string,
  pointedEars: boolean
): { browMat: THREE.MeshStandardMaterial; chinMesh: THREE.Mesh; eyeLids: THREE.Mesh[] } {
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f6f8fc', roughness: 0.42 });
  const irisOuterMat = new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.36 });
  const innerCol = new THREE.Color(irisHex).offsetHSL(0.02, 0.08, 0.22);
  const irisInnerMat = new THREE.MeshBasicMaterial({ color: innerCol });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0c0d14' });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lidMat = actorMat({ color: '#1b1416', roughness: 0.84 }, 0.16, 0.28, 0.04);
  const browMat = actorMat({ color: browHex, roughness: 0.86 }, 0.22, 0.3, 0.04);
  const lipMat = actorMat({ color: '#cc9786', roughness: 0.82 }, 0.18, 0.26, 0.04);

  const eyeLids: THREE.Mesh[] = [];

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
    eyeLids.push(lid);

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

  return { browMat, chinMesh: chin, eyeLids };
}

// Pitch (around X) added to the melee grip socket so equipped swords, scimitars,
// axes and pickaxes extend forward out of the fist instead of up through the
// wrist/forearm. Combined with weaponMount's 0.55 rad tilt this points the blade
// forward and slightly up (~80 deg from vertical, ~perpendicular to a hanging forearm).
export const MELEE_GRIP_PITCH = 0.85;

// Hand poses. Each finger is a capsule whose local +Y is the finger bone, so
// rotating around X swings the tip in the Y/Z plane and lets fingers curl around
// a grip. Thumbs are mirrored (s) so left and right hands keep thumb symmetry.
function applyHandPose(hand: THREE.Group, pose: 'open' | 'fist' | 'relaxed'): void {
  const mirror = hand.userData.mirror === true;
  const s = mirror ? -1 : 1;
  const fingers = hand.userData.fingers as THREE.Mesh[];
  const thumb = hand.userData.thumb as THREE.Mesh;
  if (pose === 'fist') {
    // Closed fist curled around a forward-pointing weapon grip.
    for (const finger of fingers) finger.rotation.set(2.05, 0, 0);
    thumb.rotation.set(0.35, 0, s * 0.85);
  } else if (pose === 'relaxed') {
    // Natural slight curl at the side instead of a stiff flat paddle.
    for (const finger of fingers) finger.rotation.set(1.75, 0, 0);
    thumb.rotation.set(0.5, 0, s * 0.55);
  } else {
    // Default open hand (fingers point up-forward).
    for (const finger of fingers) finger.rotation.set(0.95, 0, 0);
    thumb.rotation.set(0.45, 0, s * 0.65);
  }
}

export function createSculptedHand(mat: THREE.Material, mirror = false, pose: 'open' | 'fist' | 'relaxed' = 'open'): THREE.Group {
  const s = mirror ? -1 : 1;
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), mat);
  palm.scale.set(0.92, 1.05, 0.68);
  hand.add(palm);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.035, 5, 8), mat);
  thumb.position.set(s * -0.044, -0.01, 0.025);
  hand.add(thumb);

  const fingers: THREE.Mesh[] = [];
  for (let f = 0; f < 4; f++) {
    const fx = s * (-0.028 + f * 0.019);
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.042, 4, 7), mat);
    finger.position.set(fx, -0.042, 0.022);
    hand.add(finger);
    fingers.push(finger);
  }

  hand.userData.mirror = mirror;
  hand.userData.fingers = fingers;
  hand.userData.thumb = thumb;
  applyHandPose(hand, pose);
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

export function createDetailedCapeGeometry(width: number, height: number): {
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

export function createTunicTorsoGeometry(): THREE.LatheGeometry {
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

// Tier metal colors (Bronze, Iron, Steel, Black, Mithril, Adamant, Rune)
const TIER_METAL_COLORS: Record<string, string> = {
  bronze: '#b07645',
  iron: '#82888f',
  steel: '#c4ccd4',
  black: '#2a2d34',
  mithril: '#3f63b5',
  adamant: '#3d7550',
  rune: '#38bfd4'
};

function resolveMetalTierKey(itemId: string): string | null {
  for (const key of Object.keys(TIER_METAL_COLORS)) {
    if (itemId.startsWith(`${key}_`)) return key;
  }
  return null;
}

function resolveMetalTierColor(itemId: string, fallback = '#c4ccd4'): string {
  const key = resolveMetalTierKey(itemId);
  return key ? TIER_METAL_COLORS[key] : fallback;
}

function makeEquipMat(
  params: THREE.MeshStandardMaterialParameters,
  rimStrength = 0.32,
  shadowStrength = 0.34,
  celSpecular = 0.08
): THREE.MeshStandardMaterial {
  const softened: THREE.MeshStandardMaterialParameters = {
    ...params,
    roughness: Math.max(params.roughness ?? 0.82, 0.78),
    ...(params.metalness !== undefined ? { metalness: Math.min(params.metalness, 0.4) } : {})
  };
  const mat = actorMat(
    softened,
    Math.min(rimStrength, 0.34),
    shadowStrength,
    Math.min(celSpecular, 0.1)
  );
  mat.userData.ownedByEquip = true;
  return mat;
}

function disposeGroupChildren(group: THREE.Group): void {
  for (const child of [...group.children]) {
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && m.userData?.ownedByEquip) {
            m.dispose();
          }
        }
      }
    });
    group.remove(child);
  }
}

function createDaggerBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.38);
  shape.lineTo(0.032, 0.22);
  shape.lineTo(0.04, 0.0);
  shape.lineTo(-0.04, 0.0);
  shape.lineTo(-0.032, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006
  });
  geo.translate(0, 0, -0.005);
  geo.computeVertexNormals();
  return geo;
}

function createScimitarBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.042, 0);
  shape.quadraticCurveTo(-0.015, 0.35, 0.075, 0.68);
  shape.quadraticCurveTo(0.14, 0.88, 0.175, 0.94);
  shape.quadraticCurveTo(0.18, 0.72, 0.11, 0.42);
  shape.quadraticCurveTo(0.07, 0.18, 0.048, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.007,
    bevelThickness: 0.007
  });
  geo.translate(0, 0, -0.0055);
  geo.computeVertexNormals();
  return geo;
}

function createGreatswordBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.32);
  shape.lineTo(0.068, 1.06);
  shape.lineTo(0.082, 0.0);
  shape.lineTo(-0.082, 0.0);
  shape.lineTo(-0.068, 1.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.011,
    bevelThickness: 0.011
  });
  geo.translate(0, 0, -0.008);
  geo.computeVertexNormals();
  return geo;
}

function buildMeleeWeaponGroup(itemId: string): THREE.Group {
  const group = new THREE.Group();
  const metalColor = resolveMetalTierColor(itemId, '#c4ccd4');
  const darkMetalColor = new THREE.Color(metalColor).multiplyScalar(0.58).getStyle();
  const metalMat = makeEquipMat({ color: metalColor, metalness: 0.84, roughness: 0.24 }, 0.64, 0.32);
  const darkMat = makeEquipMat({ color: darkMetalColor, metalness: 0.78, roughness: 0.34 }, 0.5, 0.38);
  const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.82, roughness: 0.26 }, 0.64, 0.3);
  const leatherMat = makeEquipMat({ color: '#573620', roughness: 0.82 }, 0.44, 0.42);
  const woodMat = makeEquipMat({ color: '#7a5230', roughness: 0.78 }, 0.44, 0.38);
  const gemMat = new THREE.MeshStandardMaterial({
    color: itemId.startsWith('rune_') ? '#67e8f9' : '#38bdf8',
    emissive: itemId.startsWith('rune_') ? '#06b6d4' : '#0284c7',
    emissiveIntensity: itemId.startsWith('rune_') ? 1.45 : 0.65,
    roughness: 0.16,
    metalness: 0.25
  });
  gemMat.userData.ownedByEquip = true;

  if (itemId.includes('dagger')) {
    group.name = `weapon_dagger_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.18, 10), leatherMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), goldMat);
    pommel.position.y = -0.11;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.034), goldMat);
    guard.position.y = 0.095;
    const blade = new THREE.Mesh(createDaggerBladeGeometry(), metalMat);
    blade.position.y = 0.105;
    group.add(grip, pommel, guard, blade);
  } else if (itemId.includes('scimitar')) {
    group.name = `weapon_scimitar_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.22, 12), leatherMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), goldMat);
    pommel.position.y = -0.13;
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 8, 16, Math.PI * 1.15), goldMat);
    guard.rotation.z = -Math.PI * 0.52;
    guard.position.set(0.035, 0.02, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.038), goldMat);
    cross.position.set(0.01, 0.1, 0);
    const blade = new THREE.Mesh(createScimitarBladeGeometry(), metalMat);
    blade.position.y = 0.11;
    group.add(grip, pommel, guard, cross, blade);
  } else if (itemId.includes('greatsword')) {
    group.name = `weapon_greatsword_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 12), leatherMat);
    grip.position.y = -0.06;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 1), goldMat);
    pommel.position.y = -0.25;
    const guard = new THREE.Mesh(createWingedCrossguardGeometry(), goldMat);
    guard.scale.set(1.38, 1.15, 1.2);
    guard.position.y = 0.11;
    const hiltGem = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), gemMat);
    hiltGem.position.set(0, 0.115, 0.038);
    const blade = new THREE.Mesh(createGreatswordBladeGeometry(), metalMat);
    blade.position.y = 0.12;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.88, 0.042), darkMat);
    fuller.position.y = 0.58;
    group.add(grip, pommel, guard, hiltGem, blade, fuller);
  } else if (itemId.includes('pickaxe')) {
    group.name = `weapon_pickaxe_${itemId}`;
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.84, 10), woodMat);
    haft.position.y = 0.28;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.09, 10), darkMat);
    collar.position.y = 0.66;
    const pickCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.54, 0),
      new THREE.Vector3(-0.18, 0.67, 0),
      new THREE.Vector3(0, 0.7, 0),
      new THREE.Vector3(0.18, 0.67, 0),
      new THREE.Vector3(0.34, 0.54, 0)
    ]);
    const pickHead = new THREE.Mesh(new THREE.TubeGeometry(pickCurve, 18, 0.03, 8, false), metalMat);
    const tipL = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), metalMat);
    tipL.position.set(-0.38, 0.49, 0);
    tipL.rotation.z = 2.35;
    const tipR = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), metalMat);
    tipR.position.set(0.38, 0.49, 0);
    tipR.rotation.z = -2.35;
    group.add(haft, collar, pickHead, tipL, tipR);
  } else if (itemId.includes('axe')) {
    group.name = `weapon_axe_${itemId}`;
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.84, 10), woodMat);
    haft.position.y = 0.28;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.11, 10), darkMat);
    collar.position.y = 0.64;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.06);
    bladeShape.lineTo(0.22, 0.17);
    bladeShape.quadraticCurveTo(0.28, 0, 0.22, -0.17);
    bladeShape.lineTo(0, -0.06);
    bladeShape.closePath();
    const axeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.008,
      bevelThickness: 0.008
    });
    axeGeo.translate(0.02, 0.64, -0.011);
    const axeBlade = new THREE.Mesh(axeGeo, metalMat);
    const backSpike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 6), darkMat);
    backSpike.rotation.z = Math.PI / 2;
    backSpike.position.set(-0.08, 0.64, 0);
    group.add(haft, collar, axeBlade, backSpike);
  } else {
    // Classic sword
    group.name = `weapon_sword_${itemId}`;
    const gripPts = [
      new THREE.Vector2(0.024, -0.14),
      new THREE.Vector2(0.029, -0.08),
      new THREE.Vector2(0.025, -0.02),
      new THREE.Vector2(0.029, 0.04),
      new THREE.Vector2(0.024, 0.09)
    ];
    const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 12), leatherMat);
    const pommelPts = [
      new THREE.Vector2(0.0, -0.22),
      new THREE.Vector2(0.048, -0.18),
      new THREE.Vector2(0.036, -0.14),
      new THREE.Vector2(0.0, -0.13)
    ];
    const pommel = new THREE.Mesh(new THREE.LatheGeometry(pommelPts, 12), goldMat);
    const crossguard = new THREE.Mesh(createWingedCrossguardGeometry(), goldMat);
    crossguard.position.y = 0.1;
    const hiltGem = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), gemMat);
    hiltGem.scale.set(0.85, 1.15, 0.85);
    hiltGem.position.set(0, 0.105, 0.03);
    const hiltGemBack = hiltGem.clone();
    hiltGemBack.position.z = -0.03;
    const blade = new THREE.Mesh(createSwordBladeGeometry(), metalMat);
    blade.position.y = 0.11;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.032), darkMat);
    fuller.position.y = 0.44;
    group.add(grip, pommel, crossguard, hiltGem, hiltGemBack, blade, fuller);
  }

  applyShadowRecursive(group);
  return group;
}

function buildBowGroup(itemId: string): { group: THREE.Group; nockedArrow: THREE.Group } {
  const group = new THREE.Group();
  group.name = `weapon_bow_${itemId}`;
  const isLongbow = itemId.includes('longbow');
  const woodColorMap: Record<string, string> = {
    shortbow: '#9c7244',
    oak_shortbow: '#8c5e35',
    willow_shortbow: '#9d8958',
    maple_shortbow: '#a86432',
    yew_shortbow: '#4e3322',
    magic_longbow: '#385ea8'
  };
  const staveColor = woodColorMap[itemId] ?? '#8c5e35';
  const staveMat = makeEquipMat(
    {
      color: staveColor,
      roughness: isLongbow ? 0.42 : 0.76,
      metalness: isLongbow ? 0.25 : 0.05
    },
    isLongbow ? 0.7 : 0.46,
    0.38
  );
  const leatherMat = makeEquipMat({ color: '#4d301c', roughness: 0.84 }, 0.42, 0.42);
  const tipMat = makeEquipMat(
    itemId === 'magic_longbow'
      ? { color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 1.2, roughness: 0.2 }
      : { color: '#e8bc52', metalness: 0.8, roughness: 0.26 },
    0.64,
    0.3
  );
  const stringMat = new THREE.MeshBasicMaterial({ color: '#ece6da' });
  stringMat.userData.ownedByEquip = true;
  const arrowWoodMat = makeEquipMat({ color: '#a07246', roughness: 0.8 }, 0.44, 0.4);
  const arrowSteelMat = makeEquipMat({ color: '#c4ccd4', metalness: 0.85, roughness: 0.25 }, 0.62, 0.34);
  const fletchMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0', side: THREE.DoubleSide });
  fletchMat.userData.ownedByEquip = true;

  const span = isLongbow ? 0.7 : 0.54;
  const arcZ = isLongbow ? 0.23 : 0.19;
  const backZ = isLongbow ? -0.19 : -0.16;

  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -span, backZ),
    new THREE.Vector3(0, -span * 0.65, -0.02),
    new THREE.Vector3(0, -span * 0.34, arcZ * 0.74),
    new THREE.Vector3(0, 0, arcZ),
    new THREE.Vector3(0, span * 0.34, arcZ * 0.74),
    new THREE.Vector3(0, span * 0.65, -0.02),
    new THREE.Vector3(0, span, backZ)
  ]);
  const bowLimb = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 26, isLongbow ? 0.028 : 0.026, 10, false), staveMat);
  const bowGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.16, 12), leatherMat);
  bowGrip.position.set(0, 0, arcZ);

  const bowTipTop = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 10), tipMat);
  bowTipTop.position.set(0, span + 0.02, backZ - 0.01);
  bowTipTop.rotation.x = -0.8;
  const bowTipBot = bowTipTop.clone();
  bowTipBot.position.y = -(span + 0.02);
  bowTipBot.rotation.x = Math.PI + 0.8;

  const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, span * 2.02, 6), stringMat);
  bowString.position.set(0, 0, backZ);

  // Visible nocked arrow group (shifted slightly back during draw animation)
  const nockedArrow = new THREE.Group();
  nockedArrow.name = 'nocked_arrow';
  const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.7, 8), arrowWoodMat);
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.set(0, 0, 0.16);
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 6), arrowSteelMat);
  arrowTip.rotation.x = Math.PI / 2;
  arrowTip.position.set(0, 0, 0.52);
  const fletchA = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.11), fletchMat);
  fletchA.position.set(0, 0, -0.14);
  fletchA.rotation.y = Math.PI / 2;
  const fletchB = fletchA.clone();
  fletchB.rotation.z = Math.PI / 2;
  nockedArrow.add(arrowShaft, arrowTip, fletchA, fletchB);

  group.add(bowLimb, bowGrip, bowTipTop, bowTipBot, bowString, nockedArrow);
  group.position.set(0.02, 0.06, 0.14);
  applyShadowRecursive(group);
  return { group, nockedArrow };
}

function buildStaffGroup(itemId: string): { group: THREE.Group; orb: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = `weapon_staff_${itemId}`;

  const specs: Record<
    string,
    { shaft: string; metal: string; orb: string; emissive: string; scale: number; height: number }
  > = {
    apprentice_staff: {
      shaft: '#7a5230',
      metal: '#b07645',
      orb: '#7dd3fc',
      emissive: '#0284c7',
      scale: 0.85,
      height: 1.18
    },
    battlestaff: {
      shaft: '#4a3525',
      metal: '#82888f',
      orb: '#67e8f9',
      emissive: '#06b6d4',
      scale: 1.0,
      height: 1.24
    },
    elemental_staff: {
      shaft: '#8e7c58',
      metal: '#c4ccd4',
      orb: '#fbbf24',
      emissive: '#d97706',
      scale: 1.08,
      height: 1.26
    },
    eldorian_staff: {
      shaft: '#4e3322',
      metal: '#e8bc52',
      orb: '#f87171',
      emissive: '#dc2626',
      scale: 1.18,
      height: 1.32
    },
    runic_sceptre: {
      shaft: '#294854',
      metal: '#38bfd4',
      orb: '#67e8f9',
      emissive: '#0891b2',
      scale: 1.12,
      height: 1.04
    }
  };
  const spec = specs[itemId] ?? specs.battlestaff;

  const shaftMat = makeEquipMat({ color: spec.shaft, roughness: 0.8 }, 0.46, 0.42);
  const metalMat = makeEquipMat({ color: spec.metal, metalness: 0.82, roughness: 0.25 }, 0.64, 0.3);
  const orbMat = new THREE.MeshStandardMaterial({
    color: spec.orb,
    emissive: spec.emissive,
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.2
  });
  orbMat.userData.ownedByEquip = true;
  const haloMat = new THREE.MeshBasicMaterial({ color: spec.orb });
  haloMat.userData.ownedByEquip = true;

  const h = spec.height;
  const shaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.38, 0),
    new THREE.Vector3(0.032, h * 0.1, 0.02),
    new THREE.Vector3(-0.038, h * 0.5, -0.02),
    new THREE.Vector3(0.026, h * 0.82, 0.02),
    new THREE.Vector3(0, h, 0)
  ]);
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 22, 0.03, 10, false), shaftMat);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 10, 18), metalMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = h - 0.06;

  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2;
    const prongCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.045, h - 0.08, Math.sin(a) * 0.045),
      new THREE.Vector3(Math.cos(a) * 0.135, h + 0.08, Math.sin(a) * 0.135),
      new THREE.Vector3(Math.cos(a) * 0.075, h + 0.24, Math.sin(a) * 0.075)
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(prongCurve, 10, 0.016, 8, false), metalMat));
  }

  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105 * spec.scale, 1), orbMat);
  orb.position.y = h + 0.1;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17 * spec.scale, 0.01, 8, 22), haloMat);
  halo.position.y = h + 0.1;
  halo.rotation.x = 0.6;

  group.add(shaft, collar, orb, halo);
  applyShadowRecursive(group);
  return { group, orb };
}

function buildShieldGroup(itemId: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `shield_${itemId}`;
  const isWood = itemId === 'wooden_shield';
  const bodyColor = isWood ? '#7a5230' : resolveMetalTierColor(itemId, '#82888f');
  const trimColor = isWood ? '#b07645' : '#e8bc52';

  const bodyMat = makeEquipMat(
    { color: bodyColor, roughness: isWood ? 0.78 : 0.28, metalness: isWood ? 0.08 : 0.8 },
    0.58,
    0.34
  );
  const trimMat = makeEquipMat({ color: trimColor, metalness: 0.82, roughness: 0.26 }, 0.64, 0.3);
  const rivetMat = makeEquipMat({ color: '#c4ccd4', metalness: 0.82, roughness: 0.26 }, 0.6, 0.34);

  if (isWood) {
    // Round wooden buckler
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 18), bodyMat);
    buckler.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.022, 8, 22), trimMat);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), trimMat);
    boss.scale.set(1, 1, 0.55);
    boss.position.z = 0.026;
    group.add(buckler, rim, boss);
  } else {
    // Curved heraldic kiteshield
    const shieldGeo = createCurvedShieldGeometry();
    const shieldBody = new THREE.Mesh(shieldGeo, bodyMat);
    const shieldRim = new THREE.Mesh(shieldGeo, trimMat);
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
    const shieldEmblem = new THREE.Mesh(emblemGeo, trimMat);
    shieldEmblem.position.z = 0.042;
    const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), trimMat);
    shieldBoss.scale.set(1, 1, 0.5);
    shieldBoss.position.z = 0.052;
    for (const [rx, ry] of [
      [-0.19, 0.22],
      [0.19, 0.22],
      [-0.18, -0.05],
      [0.18, -0.05],
      [0, -0.3]
    ]) {
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), rivetMat);
      rivet.position.set(rx, ry, 0.025);
      group.add(rivet);
    }
    group.add(shieldRim, shieldBody, shieldEmblem, shieldBoss);
  }

  group.position.set(-0.12, -0.28, 0.17);
  group.rotation.y = -0.38;
  applyShadowRecursive(group);
  return group;
}

function buildHeadArmorGroup(itemId: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `head_${itemId}`;

  if (itemId === 'leather_cowl') {
    const leatherMat = makeEquipMat({ color: '#6b4528', roughness: 0.85, side: THREE.DoubleSide }, 0.48, 0.4);
    const trimMat = makeEquipMat({ color: '#a07246', roughness: 0.8 }, 0.48, 0.4);
    const cowlPts = [
      new THREE.Vector2(0.185, 0.08),
      new THREE.Vector2(0.222, 0.18),
      new THREE.Vector2(0.232, 0.3),
      new THREE.Vector2(0.205, 0.39),
      new THREE.Vector2(0.13, 0.45),
      new THREE.Vector2(0.0, 0.475)
    ];
    const shell = new THREE.Mesh(new THREE.LatheGeometry(cowlPts, 20, Math.PI * 0.34, Math.PI * 1.32), leatherMat);
    shell.scale.set(0.98, 1.0, 1.08);
    shell.position.set(0, 0.025, -0.012);
    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.042, 10, 20), trimMat);
    neckCollar.rotation.x = Math.PI / 2;
    neckCollar.position.set(0, 0.06, -0.01);
    const browTrim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 8, 22), trimMat);
    browTrim.rotation.x = Math.PI / 2 - 0.12;
    browTrim.position.set(0, 0.31, 0.01);
    group.add(shell, neckCollar, browTrim);
  } else if (itemId === 'mystic_hat') {
    const clothMat = makeEquipMat({ color: '#2b3e7a', roughness: 0.82, side: THREE.DoubleSide }, 0.56, 0.4);
    const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.72, roughness: 0.32 }, 0.62, 0.32);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.032, 24), clothMat);
    brim.position.set(0, 0.31, -0.01);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.48, 20), clothMat);
    cone.position.set(0, 0.54, -0.03);
    cone.rotation.x = -0.18;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 8, 22), goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.34, -0.01);
    group.add(brim, cone, band);
  } else {
    // Metal bascinet / crested helm tinted by tier
    const tierKey = resolveMetalTierKey(itemId);
    const metalColor = resolveMetalTierColor(itemId, '#c4ccd4');
    const metalMat = makeEquipMat({ color: metalColor, metalness: 0.84, roughness: 0.24 }, 0.64, 0.32);
    const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.82, roughness: 0.26 }, 0.64, 0.3);
    const plumeMat = makeEquipMat(
      { color: tierKey === 'rune' ? '#38bfd4' : tierKey === 'adamant' ? '#3d7550' : tierKey === 'mithril' ? '#3f63b5' : '#8e2430', roughness: 0.82 },
      0.56,
      0.4
    );
    const helmPts = [
      new THREE.Vector2(0.198, 0.2),
      new THREE.Vector2(0.228, 0.26),
      new THREE.Vector2(0.226, 0.34),
      new THREE.Vector2(0.19, 0.42),
      new THREE.Vector2(0.108, 0.472),
      new THREE.Vector2(0.0, 0.492)
    ];
    const helmDome = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 20), metalMat);
    helmDome.position.set(0, 0.015, -0.012);
    const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.022, 10, 24), goldMat);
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
    group.add(helmDome, helmBand, nasal, crest);

    if (tierKey !== 'bronze' && tierKey !== 'iron') {
      const plumeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.49, -0.08),
        new THREE.Vector3(0, 0.46, -0.28),
        new THREE.Vector3(0, 0.32, -0.44),
        new THREE.Vector3(0, 0.16, -0.5)
      ]);
      const plume = new THREE.Mesh(new THREE.TubeGeometry(plumeCurve, 14, 0.052, 8, false), plumeMat);
      plume.scale.set(0.65, 1.0, 1.0);
      group.add(plume);
    }
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), metalMat);
      cheek.scale.set(0.45, 1.05, 0.88);
      cheek.position.set(side * 0.18, 0.16, 0.02);
      group.add(cheek);
    }
  }

  applyShadowRecursive(group);
  return group;
}

function buildBodyArmorGroup(itemId: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `body_${itemId}`;
  const isRobe = itemId === 'mystic_robe_top';
  const isLeather = itemId === 'leather_body' || itemId === 'hard_leather_body' || itemId === 'wyrmhide_body';

  if (isRobe) {
    const robeMat = makeEquipMat({ color: '#2b3e7a', roughness: 0.84, side: THREE.DoubleSide }, 0.56, 0.4);
    const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.72, roughness: 0.3 }, 0.62, 0.32);
    const robePts = [
      new THREE.Vector2(0.0, 0.08),
      new THREE.Vector2(0.255, 0.12),
      new THREE.Vector2(0.275, 0.36),
      new THREE.Vector2(0.295, 0.54),
      new THREE.Vector2(0.2, 0.65)
    ];
    const overlay = new THREE.Mesh(new THREE.LatheGeometry(robePts, 18), robeMat);
    overlay.scale.set(1.06, 1.0, 0.86);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 8, 22), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.64;
    const runeSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), goldMat);
    runeSigil.position.set(0, 0.42, 0.26);
    group.add(overlay, trim, runeSigil);
  } else if (isLeather) {
    const hideColor =
      itemId === 'wyrmhide_body' ? '#7a2822' : itemId === 'hard_leather_body' ? '#54341e' : '#7c5130';
    const hideMat = makeEquipMat({ color: hideColor, roughness: 0.82, side: THREE.DoubleSide }, 0.48, 0.4);
    const strapMat = makeEquipMat({ color: '#3b2416', roughness: 0.84 }, 0.42, 0.42);
    const pts = [
      new THREE.Vector2(0.0, 0.15),
      new THREE.Vector2(0.23, 0.19),
      new THREE.Vector2(0.265, 0.38),
      new THREE.Vector2(0.285, 0.53),
      new THREE.Vector2(0.19, 0.63)
    ];
    const jerkin = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), hideMat);
    jerkin.scale.set(1.06, 1.0, 0.86);
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.025), strapMat);
    strapL.position.set(-0.11, 0.38, 0.22);
    const strapR = strapL.clone();
    strapR.position.x = 0.11;
    group.add(jerkin, strapL, strapR);
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        hideMat
      );
      shoulder.scale.set(1.05, 0.78, 1.0);
      shoulder.rotation.z = side * -0.4;
      shoulder.position.set(side * 0.32, 0.58, 0);
      group.add(shoulder);
    }
  } else {
    // Metal platebody cuirass + layered pauldrons tinted by tier
    const metalColor = resolveMetalTierColor(itemId, '#c4ccd4');
    const darkColor = new THREE.Color(metalColor).multiplyScalar(0.68).getStyle();
    const metalMat = makeEquipMat({ color: metalColor, metalness: 0.84, roughness: 0.24 }, 0.64, 0.32);
    const darkMat = makeEquipMat({ color: darkColor, metalness: 0.78, roughness: 0.32 }, 0.52, 0.36);
    const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.82, roughness: 0.26 }, 0.64, 0.3);

    const plackartPts = [
      new THREE.Vector2(0.0, 0.16),
      new THREE.Vector2(0.225, 0.2),
      new THREE.Vector2(0.268, 0.38),
      new THREE.Vector2(0.288, 0.52),
      new THREE.Vector2(0.19, 0.62)
    ];
    const cuirass = new THREE.Mesh(new THREE.LatheGeometry(plackartPts, 18), darkMat);
    cuirass.scale.set(1.06, 1.0, 0.86);
    cuirass.position.z = 0.008;

    const plackartTrimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.23, 0.52, 0.118),
      new THREE.Vector3(-0.17, 0.28, 0.212),
      new THREE.Vector3(0, 0.195, 0.236),
      new THREE.Vector3(0.17, 0.28, 0.212),
      new THREE.Vector3(0.23, 0.52, 0.118)
    ]);
    const trim = new THREE.Mesh(new THREE.TubeGeometry(plackartTrimCurve, 20, 0.013, 8, false), goldMat);
    group.add(cuirass, trim);

    for (const side of [-1, 1] as const) {
      const p = new THREE.Group();
      const upperDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        darkMat
      );
      upperDome.scale.set(1.08, 0.88, 1.04);
      upperDome.rotation.z = side * -0.42;
      const upperRim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.02, 10, 20), goldMat);
      upperRim.rotation.x = Math.PI / 2;
      upperRim.rotation.y = side * 0.42;
      upperRim.position.y = -0.006;

      const lowerPlate = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, Math.PI * 0.15, Math.PI * 0.42),
        metalMat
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
      group.add(p);
    }
  }

  applyShadowRecursive(group);
  return group;
}

function buildLegsArmorGroups(itemId: string): {
  waistGroup: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
} {
  const waistGroup = new THREE.Group();
  waistGroup.name = `legs_waist_${itemId}`;
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  const isRobe = itemId === 'mystic_robe_bottom';
  const isLeather = itemId === 'leather_chaps' || itemId === 'wyrmhide_chaps';

  const makeSingleLegArmor = (): THREE.Group => {
    const g = new THREE.Group();
    if (isRobe) {
      const mat = makeEquipMat({ color: '#2b3e7a', roughness: 0.84 }, 0.54, 0.4);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.36, 14), mat);
      cuff.position.y = -0.22;
      g.add(cuff);
    } else if (isLeather) {
      const color = itemId === 'wyrmhide_chaps' ? '#7a2822' : '#7c5130';
      const mat = makeEquipMat({ color, roughness: 0.82 }, 0.48, 0.4);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.098, 0.32, 14), mat);
      thigh.position.y = -0.17;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.094, 12, 8), mat);
      knee.scale.set(0.95, 0.88, 1.05);
      knee.position.set(0, -0.33, 0.022);
      g.add(thigh, knee);
    } else {
      const metalColor = resolveMetalTierColor(itemId, '#c4ccd4');
      const metalMat = makeEquipMat({ color: metalColor, metalness: 0.84, roughness: 0.24 }, 0.64, 0.32);
      const cuisse = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.098, 0.3, 14), metalMat);
      cuisse.position.y = -0.16;
      const kneeCop = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), metalMat);
      kneeCop.scale.set(0.96, 0.92, 1.1);
      kneeCop.position.set(0, -0.33, 0.026);
      const greavePts = [
        new THREE.Vector2(0.078, -0.61),
        new THREE.Vector2(0.09, -0.48),
        new THREE.Vector2(0.102, -0.34)
      ];
      const greave = new THREE.Mesh(new THREE.LatheGeometry(greavePts, 14), metalMat);
      g.add(cuisse, kneeCop, greave);
    }
    return g;
  };

  if (isRobe) {
    const robeMat = makeEquipMat({ color: '#2b3e7a', roughness: 0.84, side: THREE.DoubleSide }, 0.54, 0.4);
    const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.72, roughness: 0.3 }, 0.62, 0.32);
    const skirtPts = [
      new THREE.Vector2(0.32, -0.48),
      new THREE.Vector2(0.285, -0.22),
      new THREE.Vector2(0.25, 0.08)
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 20), robeMat);
    skirt.scale.set(1.06, 1.0, 0.86);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 22), goldMat);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.06, 0.86, 1);
    hem.position.y = -0.47;
    waistGroup.add(skirt, hem);
  } else {
    const color = isLeather
      ? itemId === 'wyrmhide_chaps'
        ? '#7a2822'
        : '#7c5130'
      : resolveMetalTierColor(itemId, '#c4ccd4');
    const mat = makeEquipMat(
      { color, metalness: isLeather ? 0.1 : 0.82, roughness: isLeather ? 0.82 : 0.26 },
      0.6,
      0.34
    );
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.38), mat);
    tasset.position.y = 0.04;
    waistGroup.add(tasset);
  }

  leftLegGroup.add(makeSingleLegArmor());
  rightLegGroup.add(makeSingleLegArmor());
  applyShadowRecursive(waistGroup);
  applyShadowRecursive(leftLegGroup);
  applyShadowRecursive(rightLegGroup);
  return { waistGroup, leftLegGroup, rightLegGroup };
}

function buildCapeGroup(
  itemId: string,
  baseCapeColor: string
): { group: THREE.Group; capeMesh: THREE.Mesh; basePositions: Float32Array } {
  const group = new THREE.Group();
  group.name = `cape_${itemId}`;
  const isWarden = itemId === 'warden_cape';
  const capeColor = isWarden ? '#6e1f2a' : itemId === 'travelers_cape' ? '#2e5939' : baseCapeColor;
  const mat = makeEquipMat({ color: capeColor, roughness: 0.84, side: THREE.DoubleSide }, 0.6, 0.42);
  const goldMat = makeEquipMat({ color: '#e8bc52', metalness: 0.82, roughness: 0.26 }, 0.64, 0.3);

  const { geo: capeGeo, basePositions } = createDetailedCapeGeometry(isWarden ? 0.68 : 0.62, isWarden ? 0.98 : 0.94);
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

export function getWeaponAnimKind(equipment?: EquipmentState | null): WeaponAnimKind {
  const weaponId = equipment?.weapon?.itemId;
  if (!weaponId) return 'unarmed';
  const def = getItemDef(weaponId);
  if (def?.attackCategory === 'ranged') return 'bow';
  if (def?.attackCategory === 'magic') return 'staff';
  if (def?.attackCategory === 'melee') return 'melee';
  return 'unarmed';
}

export function createArticulatedPlayer(textures: ProceduralTextureLibrary): ArticulatedPlayerRig {
  const root = new THREE.Group();
  const fab = fabricMaps(textures);
  const timber = woodMaps(textures, 'timber');

  const darkSteelMat = actorMat({ color: '#535c6b', metalness: 0.36, roughness: 0.8 }, 0.3, 0.34, 0.09);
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
  const leatherMat = actorMat({ color: '#573620', roughness: 0.85, ...timber }, 0.26, 0.34, 0.05);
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

  // Sculpted Bare Legs — trousers & leather boots only (no baked knee cops or plate greaves)
  const buildLeg = (side: -1 | 1): { pivot: THREE.Group; armorGroup: THREE.Group } => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.72, 0);

    const thighPts = [
      new THREE.Vector2(0.0, -0.34),
      new THREE.Vector2(0.088, -0.32),
      new THREE.Vector2(0.112, -0.14),
      new THREE.Vector2(0.105, 0.0)
    ];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 18), tunicMat);

    const bootShaftPts = [
      new THREE.Vector2(0.072, -0.62),
      new THREE.Vector2(0.084, -0.49),
      new THREE.Vector2(0.096, -0.34)
    ];
    const bootShaft = new THREE.Mesh(new THREE.LatheGeometry(bootShaftPts, 18), bootMat);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 10, 18), leatherMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.38;

    const bootBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 10, 16), bootMat);
    bootBase.rotation.x = Math.PI / 2;
    bootBase.scale.set(1.02, 1.0, 0.86);
    bootBase.position.set(0, -0.66, 0.055);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.032, 0.24), darkSteelMat);
    sole.position.set(0, -0.71, 0.055);

    const armorGroup = new THREE.Group();
    armorGroup.name = side < 0 ? 'leftLegArmorGroup' : 'rightLegArmorGroup';

    legPivot.add(thigh, bootShaft, cuff, bootBase, sole, armorGroup);
    return { pivot: legPivot, armorGroup };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  const leftLegPivot = leftLeg.pivot;
  const rightLegPivot = rightLeg.pivot;
  const leftLegArmorGroup = leftLeg.armorGroup;
  const rightLegArmorGroup = rightLeg.armorGroup;
  root.add(leftLegPivot, rightLegPivot);

  // Torso Pivot (y = 0.72) — base tunic & belt only (no baked plackart or pauldrons)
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

  const vNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.655, 0.155),
    new THREE.Vector3(-0.075, 0.54, 0.245),
    new THREE.Vector3(0, 0.44, 0.268),
    new THREE.Vector3(0.075, 0.54, 0.245),
    new THREE.Vector3(0.14, 0.655, 0.155)
  ]);
  const vNeckTrim = new THREE.Mesh(new THREE.TubeGeometry(vNeckCurve, 16, 0.015, 8, false), goldMat);

  // Named sockets for dynamic body/legs equipment
  const torsoSocket = new THREE.Group();
  torsoSocket.name = 'torsoSocket';
  const legsSocket = new THREE.Group();
  legsSocket.name = 'legsSocket';

  torsoPivot.add(
    tunic,
    skirtHem,
    collarTrim,
    vNeckTrim,
    belt,
    buckle,
    pouch,
    pouchStud,
    torsoSocket,
    legsSocket
  );

  // Cape Pivot & empty capeSocket (no default cape baked in)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.64, -0.245);
  const capeSocket = new THREE.Group();
  capeSocket.name = 'capeSocket';
  capePivot.add(capeSocket);
  torsoPivot.add(capePivot);

  // Sculpted Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.095, 0.14, 16), skinMat);
  neck.position.y = 0.03;
  const headMesh = new THREE.Mesh(createSculptedHeadGeometry(20), skinMat);
  headMesh.position.y = 0.02;
  headPivot.add(neck, headMesh);
  const { browMat, chinMesh, eyeLids } = addSculptedFaceFeatures(headPivot, skinMat, '#10b981', '#4d321c', true);

  // Tucked temple locks framing cheekbones cleanly when wearing Ranger Hood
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

  // Switchable Headgear 1: Adventurer's Pointed Hood (appearance option when no head armor is equipped)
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

  const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 12, 22), tunicMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.scale.set(1.06, 0.94, 1.0);
  cowl.position.set(0, 0.032, -0.01);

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

  // Switchable Headgear 3: 9 Sculpted Multi-Layered 3D Hairstyles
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

  // Right Arm + Sculpted Bracer, Hand & empty rightHandSocket (no default weapon)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.355, 0.56, 0);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.18, 10, 14), tunicMat);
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
  const rHand = createSculptedHand(skinMat, true, 'relaxed');
  rHand.position.set(0, -0.46, 0.165);
  rightArmPivot.add(rUpper, rElbow, rBracer, rTrim, rHand);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.46, 0.2);
  weaponMount.rotation.set(0.55, 0, 0);
  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = 'rightHandSocket';
  const swordGroup = new THREE.Group();
  swordGroup.name = 'swordGroup';
  swordGroup.visible = false;
  swordGroup.rotation.x = MELEE_GRIP_PITCH;
  const bowGroup = new THREE.Group();
  bowGroup.name = 'bowGroup';
  bowGroup.visible = false;
  const staffGroup = new THREE.Group();
  staffGroup.name = 'staffGroup';
  staffGroup.visible = false;
  rightHandSocket.add(swordGroup, bowGroup, staffGroup);
  weaponMount.add(rightHandSocket);
  rightArmPivot.add(weaponMount);
  torsoPivot.add(rightArmPivot);

  // Left Arm + Hand & empty leftHandSocket (no default shield)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.355, 0.56, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.18, 10, 14), tunicMat);
  lUpper.position.y = -0.13;
  const lElbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkSteelMat);
  lElbow.position.set(0, -0.24, 0.01);
  const lBracer = new THREE.Mesh(new THREE.LatheGeometry(bracerPts, 14), leatherMat);
  lBracer.position.set(0, -0.02, 0.02);
  lBracer.rotation.x = -0.42;
  const lTrim = rTrim.clone();
  const lHand = createSculptedHand(skinMat, false, 'relaxed');
  lHand.position.set(0, -0.46, 0.165);

  const leftHandSocket = new THREE.Group();
  leftHandSocket.name = 'leftHandSocket';
  const shieldGroup = new THREE.Group();
  shieldGroup.name = 'shieldGroup';
  shieldGroup.visible = false;
  leftHandSocket.add(shieldGroup);

  leftArmPivot.add(lUpper, lElbow, lBracer, lTrim, lHand, leftHandSocket);
  torsoPivot.add(leftArmPivot);

  const playerContactShadow = createContactShadowDisc(0.56, 0.56, 0.54, false);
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
  applyPlayerAppearance(rig, DEFAULT_CHARACTER_APPEARANCE);
  return rig;
}

export function applyPlayerAppearance(
  rig: ArticulatedPlayerRig,
  appearance: CharacterAppearance
): void {
  rig.preferredHeadgear = appearance.headgear;
  const hasEquippedHead = rig.headSocket.children.length > 0;
  const cosmeticHelm = rig.helmGroup.getObjectByName('knightHelmCosmetic');
  if (hasEquippedHead) {
    rig.hoodGroup.visible = false;
    rig.hairGroup.visible = false;
    rig.templeLocksGroup.visible = false;
    rig.helmGroup.visible = true;
    if (cosmeticHelm) cosmeticHelm.visible = false;
  } else {
    rig.hoodGroup.visible = appearance.headgear === 'hood';
    rig.helmGroup.visible = appearance.headgear === 'helm';
    rig.hairGroup.visible = appearance.headgear === 'hair';
    rig.templeLocksGroup.visible = appearance.headgear === 'hood';
    if (cosmeticHelm) cosmeticHelm.visible = appearance.headgear === 'helm';
  }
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

  // Gender-based proportions: female = slimmer shoulders/waist (fitted tunic
  // silhouette), softer jawline, and more pronounced eyelashes. Male resets to
  // the default athletic build. Hair styles, colors, and equipped gear are
  // unaffected and keep working cleanly for either gender.
  const isFemale = appearance.gender === 'female';
  const shoulderX = isFemale ? 0.305 : 0.355;
  rig.rightArmPivot.position.x = shoulderX;
  rig.leftArmPivot.position.x = -shoulderX;
  rig.rightArmPivot.scale.x = isFemale ? 0.86 : 1;
  rig.leftArmPivot.scale.x = isFemale ? 0.86 : 1;
  rig.tunicMesh.scale.x = isFemale ? 0.90 : 1;
  rig.chinMesh.scale.set(isFemale ? 0.80 : 0.95, isFemale ? 0.80 : 0.72, isFemale ? 0.95 : 0.9);
  rig.eyeLids.forEach((lid) => {
    lid.scale.set(1, isFemale ? 1.25 : 1, 1);
  });
}

export function syncPlayerEquipmentMeshes(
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

  // 1) Weapon (rightHandSocket)
  const weaponSig = weaponId ?? '';
  if (sigs.weapon !== weaponSig) {
    sigs.weapon = weaponSig;
    disposeGroupChildren(rig.swordGroup);
    disposeGroupChildren(rig.bowGroup);
    disposeGroupChildren(rig.staffGroup);
    rig.swordGroup.visible = false;
    rig.bowGroup.visible = false;
    rig.staffGroup.visible = false;
    rig.staffOrb = null;
    rig.nockedArrow = null;

    if (weaponId) {
      const kind = getWeaponAnimKind(equipment);
      if (kind === 'bow') {
        const built = buildBowGroup(weaponId);
        rig.bowGroup.add(built.group);
        rig.nockedArrow = built.nockedArrow;
        rig.bowGroup.visible = true;
      } else if (kind === 'staff') {
        const built = buildStaffGroup(weaponId);
        rig.staffGroup.add(built.group);
        rig.staffOrb = built.orb;
        rig.staffGroup.visible = true;
      } else {
        const built = buildMeleeWeaponGroup(weaponId);
        rig.swordGroup.add(built);
        rig.swordGroup.visible = true;
      }
    }
  }
  rig.equippedWeaponKind = getWeaponAnimKind(equipment);

  // 2) Shield (leftHandSocket) — automatically hidden when 2H weapon is equipped
  const shieldSig = shieldId ?? '';
  if (sigs.shield !== shieldSig) {
    sigs.shield = shieldSig;
    disposeGroupChildren(rig.shieldGroup);
    rig.shieldGroup.visible = false;
    if (shieldId) {
      rig.shieldGroup.add(buildShieldGroup(shieldId));
      rig.shieldGroup.visible = true;
    }
  }

  // 3) Head (headSocket inside helmGroup) — hides hair, hood & cosmetic helm when equipped
  const headSig = headId ?? '';
  if (sigs.head !== headSig) {
    sigs.head = headSig;
    disposeGroupChildren(rig.headSocket);
    const cosmeticHelm = rig.helmGroup.getObjectByName('knightHelmCosmetic');
    if (headId) {
      rig.headSocket.add(buildHeadArmorGroup(headId));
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
    disposeGroupChildren(rig.torsoSocket);
    if (bodyId) {
      rig.torsoSocket.add(buildBodyArmorGroup(bodyId));
    }
  }

  // 5) Legs (legsSocket + left/right leg armor overlays)
  const legsSig = legsId ?? '';
  if (sigs.legs !== legsSig) {
    sigs.legs = legsSig;
    disposeGroupChildren(rig.legsSocket);
    disposeGroupChildren(rig.leftLegArmorGroup);
    disposeGroupChildren(rig.rightLegArmorGroup);
    if (legsId) {
      const built = buildLegsArmorGroups(legsId);
      rig.legsSocket.add(built.waistGroup);
      rig.leftLegArmorGroup.add(built.leftLegGroup);
      rig.rightLegArmorGroup.add(built.rightLegGroup);
    }
  }

  // 6) Cape (capeSocket)
  const capeSig = capeId ?? '';
  if (sigs.cape !== capeSig) {
    sigs.cape = capeSig;
    disposeGroupChildren(rig.capeSocket);
    rig.capeMesh = null;
    rig.capeBasePositions = null;
    if (capeId) {
      const built = buildCapeGroup(capeId, `#${rig.capeMat.color.getHexString()}`);
      rig.capeSocket.add(built.group);
      rig.capeMesh = built.capeMesh;
      rig.capeBasePositions = built.basePositions;
    }
  }

  // Pose the hands: the weapon hand closes into a fist curled around a melee grip,
  // while an empty off-hand relaxes into a natural side curl with mirrored thumbs.
  const isMelee = rig.equippedWeaponKind === 'melee';
  applyHandPose(rig.rightHand, isMelee ? 'fist' : 'relaxed');
  applyHandPose(rig.leftHand, 'relaxed');
}

export function animatePlayer(rig: ArticulatedPlayerRig, opts: PlayerAnimOptions): void {
  const { time, isWalking, walkPhase, combatStyle, attackPulse, gatherPulse } = opts;

  const fallbackKind: WeaponAnimKind =
    combatStyle === 'ranged_accurate' || combatStyle === 'longrange'
      ? 'bow'
      : combatStyle === 'magic_autocast'
        ? 'staff'
        : 'melee';
  const weaponKind: WeaponAnimKind = opts.equippedWeaponKind ?? rig.equippedWeaponKind ?? fallbackKind;
  const isRanged = weaponKind === 'bow';
  const isMagic = weaponKind === 'staff';
  const isUnarmed = weaponKind === 'unarmed';

  // Idle breathing & animated flowing cloth cape ripples (only when cape is equipped)
  const breath = Math.sin(time * 2.4);
  rig.torsoPivot.position.y =
    0.72 + (isWalking ? Math.abs(Math.sin(walkPhase)) * 0.055 : breath * 0.016);
  rig.capePivot.rotation.x =
    0.12 + (isWalking ? 0.34 + Math.sin(walkPhase * 2) * 0.07 : Math.sin(time * 1.8) * 0.045);
  rig.headPivot.rotation.y = Math.sin(time * 0.85) * 0.05;

  if (rig.capeMesh && rig.capeBasePositions && rig.capeSocket.children.length > 0) {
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
      posAttr.setXYZ(
        i,
        bx,
        by,
        bz - Math.abs(wave) - (isWalking ? downT * downT * 0.16 : 0.015 * downT)
      );
    }
    posAttr.needsUpdate = true;
    rig.capeMesh.geometry.computeVertexNormals();
  }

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
      // Draw pose: bow arm steady, drawing hand pulls back, nocked arrow draws taut
      rig.rightArmPivot.rotation.x = -1.25 - swing * 0.25;
      rig.leftArmPivot.rotation.x = -1.2;
      rig.torsoPivot.rotation.y = -0.32 * swing;
      if (rig.nockedArrow) {
        rig.nockedArrow.visible = true;
        rig.nockedArrow.position.z = -0.14 * swing;
      }
    } else if (isMagic) {
      rig.rightArmPivot.rotation.x = -1.05 * swing;
      if (rig.staffOrb && rig.staffGroup.visible) {
        rig.staffOrb.scale.setScalar(1 + swing * 0.65);
      }
      rig.torsoPivot.rotation.y = 0.22 * swing;
    } else if (isUnarmed) {
      // Quick forward punch jab
      rig.rightArmPivot.rotation.x = -1.45 * swing;
      rig.rightArmPivot.rotation.z = -0.1 * swing;
      rig.leftArmPivot.rotation.x = -0.5 * swing;
      rig.torsoPivot.rotation.y = -0.28 * swing;
    } else {
      // Melee slash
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
    if (rig.staffOrb && rig.staffGroup.visible) rig.staffOrb.scale.setScalar(1);
    if (rig.nockedArrow) rig.nockedArrow.position.z = 0;
  } else {
    rig.rightArmPivot.rotation.z = -0.06;
    rig.torsoPivot.rotation.y = 0;
    if (rig.staffOrb && rig.staffGroup.visible) {
      rig.staffOrb.scale.setScalar(1 + Math.sin(time * 4.2) * 0.08);
    }
    if (rig.nockedArrow) rig.nockedArrow.position.z = 0;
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

  const npcContactShadow = createContactShadowDisc(0.54, 0.54, 0.52, false);
  root.add(npcContactShadow);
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

  if (enemyId === 'chicken') {
    hitRadius = 0.56;
    hitHeight = 0.78;
    barOffsetY = 1.45;
    tagOffsetY = 1.92;
    const featherMat = actorMat({ color: '#f2ece1', roughness: 0.86 }, 0.5, 0.38);
    const combMat = actorMat({ color: '#c4322b', roughness: 0.65 }, 0.45, 0.35);
    const beakMat = actorMat({ color: '#dfa12e', roughness: 0.55 }, 0.42, 0.35);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), featherMat);
    body.scale.set(0.95, 0.82, 1.25);
    body.position.set(0, 0.36, 0);
    bodyPivot.add(body);

    const wingGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const wingL = new THREE.Mesh(wingGeo, featherMat);
    wingL.scale.set(0.35, 0.72, 1.05);
    wingL.position.set(-0.22, 0.38, -0.02);
    wingL.rotation.z = 0.2;
    const wingR = wingL.clone();
    wingR.position.x = 0.22;
    wingR.rotation.z = -0.2;
    bodyPivot.add(wingL, wingR);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 6), featherMat);
    tail.position.set(0, 0.49, -0.28);
    tail.rotation.x = -0.78;
    bodyPivot.add(tail);

    headPivot.position.set(0, 0.52, 0.22);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), featherMat);
    head.position.set(0, 0.08, 0.04);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.14), combMat);
    comb.position.set(0, 0.21, 0.04);
    const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), combMat);
    wattle.position.set(0, 0.01, 0.14);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 5), beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.07, 0.2);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
    eyeL.position.set(-0.085, 0.1, 0.12);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.085;
    headPivot.add(head, comb, wattle, beak, eyeL, eyeR);
    bodyPivot.add(headPivot);

    const legGeo = new THREE.CylinderGeometry(0.02, 0.018, 0.22, 6);
    const legL = new THREE.Group();
    legL.position.set(-0.08, 0.22, 0);
    const legLMesh = new THREE.Mesh(legGeo, beakMat);
    legLMesh.position.y = -0.11;
    const footL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.12), beakMat);
    footL.position.set(0, -0.21, 0.03);
    legL.add(legLMesh, footL);

    const legR = legL.clone();
    legR.position.x = 0.08;
    legs.push(legL, legR);
    bodyPivot.add(legL, legR);
  } else if (enemyId === 'meadow_cow') {
    hitRadius = 1.05;
    hitHeight = 1.45;
    barOffsetY = 2.35;
    tagOffsetY = 2.95;
    const hideMat = actorMat({ color: '#ffffff', roughness: 0.88, ...cowMaps(textures, 'cow') }, 0.5, 0.42);
    const spotMat = actorMat({ color: '#1a1715', roughness: 0.9 }, 0.42, 0.44);
    const snoutMat = actorMat({ roughness: 0.8, ...cowMaps(textures, 'cowAccent') }, 0.5, 0.38);
    const hornMat = actorMat({ color: '#d9cbaa', roughness: 0.55 }, 0.5, 0.34);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#140e0c' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 1.24), hideMat);
    body.position.set(0, 0.86, 0);
    bodyPivot.add(body);

    const spot1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.36), spotMat);
    spot1.position.set(0, 0.94, -0.18);
    const spot2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.28), spotMat);
    spot2.position.set(0, 0.8, 0.32);
    bodyPivot.add(spot1, spot2);

    const udder = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), snoutMat);
    udder.position.set(0, 0.54, -0.26);
    bodyPivot.add(udder);

    headPivot.position.set(0, 1.02, 0.66);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.46), hideMat);
    head.position.set(0, 0.06, 0.2);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.19, 0.16), snoutMat);
    snout.position.set(0, -0.02, 0.44);
    const hornGeo = new THREE.ConeGeometry(0.04, 0.22, 6);
    const hornL = new THREE.Mesh(hornGeo, hornMat);
    hornL.position.set(-0.2, 0.28, 0.12);
    hornL.rotation.z = 0.52;
    const hornR = hornL.clone();
    hornR.position.x = 0.2;
    hornR.rotation.z = -0.52;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eyeL.position.set(-0.19, 0.12, 0.32);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.19;
    headPivot.add(head, snout, hornL, hornR, eyeL, eyeR);
    bodyPivot.add(headPivot);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.52, 6), hideMat);
    tail.position.set(0, 0.78, -0.68);
    tail.rotation.x = 0.26;
    const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), spotMat);
    tailTuft.position.set(0, 0.52, -0.75);
    bodyPivot.add(tail, tailTuft);

    const legGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.58, 7);
    const fl = new THREE.Group();
    fl.position.set(-0.22, 0.58, 0.42);
    const flMesh = new THREE.Mesh(legGeo, hideMat);
    flMesh.position.y = -0.29;
    const hoofL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.08, 7), spotMat);
    hoofL.position.y = -0.56;
    fl.add(flMesh, hoofL);
    const fr = fl.clone();
    fr.position.x = 0.22;
    const bl = fl.clone();
    bl.position.set(-0.22, 0.58, -0.44);
    const br = fl.clone();
    br.position.set(0.22, 0.58, -0.44);
    legs.push(fl, fr, bl, br);
    bodyPivot.add(fl, fr, bl, br);
  } else if (enemyId === 'field_rat') {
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
  } else if (enemyId === 'goblin_raider' || enemyId === 'goblin') {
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
  } else if (enemyId === 'dire_wolf' || enemyId === 'young_wolf') {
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
  } else if (enemyId === 'cove_pirate' || enemyId === 'coast_smuggler') {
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

  const shadowRadius = Math.max(0.45, Math.min(1.65, hitRadius * 1.15));
  const monsterContactShadow = createContactShadowDisc(shadowRadius, shadowRadius, 0.52, isFloating);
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
