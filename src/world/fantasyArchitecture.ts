import * as THREE from 'three';
import { applyTwilightShader } from '../renderer/TwilightShader';

export type ArchType =
  | 'curtain_wall'
  | 'castle_tower'
  | 'arched_gateway'
  | 'timber_building'
  | 'blacksmith_forge'
  | 'market_stall';

export type BuildingRoofStyle = 'gable' | 'hipped' | 'steep_spire';
export type BuildingSide = 'front' | 'back' | 'left' | 'right' | 'none';

function markShadow<T extends THREE.Mesh>(mesh: T, cast = true, receive = true): T {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function makeTwilightMat(
  color: string,
  opts: {
    roughness?: number;
    metalness?: number;
    side?: THREE.Side;
    rimStrength?: number;
    shadowStrength?: number;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.84,
    metalness: opts.metalness ?? 0.04,
    ...(opts.side !== undefined ? { side: opts.side } : {}),
    ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
    ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
    ...(opts.transparent !== undefined ? { transparent: opts.transparent } : {}),
    ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {})
  });
  applyTwilightShader(mat, {
    rimStrength: opts.rimStrength ?? 0.42,
    shadowStrength: opts.shadowStrength ?? 0.44
  });
  return mat;
}

// ---------------------------------------------------------------------------
// Shared procedural geometry helpers
// ---------------------------------------------------------------------------

/**
 * Stepped beveled Gothic buttress profile extruded along Z (centered on Z=0).
 * Base rests at y=0, flush back sits at x=0, protruding toward +X.
 */
export function createSteppedButtressGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(depth, 0);
  shape.lineTo(depth, height * 0.34);
  shape.lineTo(depth * 0.68, height * 0.44);
  shape.lineTo(depth * 0.62, height * 0.72);
  shape.lineTo(depth * 0.34, height * 0.82);
  shape.lineTo(depth * 0.28, height);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: Math.min(0.03, width * 0.08),
    bevelThickness: Math.min(0.03, width * 0.08)
  });
  geo.translate(0, 0, -width * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flared concave medieval slate-shingle spire roof (Twilight Princess / FFX silhouette).
 * Base eaves sit at y=0, tip rises to y=height.
 */
export function createFlaredSpireRoofGeo(
  baseRadius: number,
  height: number,
  radialSegments = 12,
  flareFactor = 1.2
): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(baseRadius * flareFactor * 0.92, -0.06),
    new THREE.Vector2(baseRadius * flareFactor, 0.04),
    new THREE.Vector2(baseRadius * 0.86, height * 0.16),
    new THREE.Vector2(baseRadius * 0.58, height * 0.39),
    new THREE.Vector2(baseRadius * 0.32, height * 0.66),
    new THREE.Vector2(baseRadius * 0.12, height * 0.87),
    new THREE.Vector2(0.0, height)
  ];
  const geo = new THREE.LatheGeometry(pts, Math.max(8, radialSegments));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Concave curved Tudor/Gothic gable roof shell with deep overhanging eaves.
 * Ridge runs along the Z axis; spanW is across X; eaves sit near y=0.
 */
export function createConcaveGableRoofGeo(
  spanW: number,
  ridgeH: number,
  lengthZ: number,
  overhangX = 0.42,
  overhangZ = 0.46
): THREE.ExtrudeGeometry {
  const hw = spanW * 0.5;
  const totalLen = lengthZ + overhangZ * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw - overhangX, -0.14);
  shape.quadraticCurveTo(-hw * 0.52, ridgeH * 0.24, 0, ridgeH);
  shape.quadraticCurveTo(hw * 0.52, ridgeH * 0.24, hw + overhangX, -0.14);
  shape.lineTo(hw + overhangX * 0.55, -0.26);
  shape.quadraticCurveTo(hw * 0.48, ridgeH * 0.08, 0, ridgeH - 0.2);
  shape.quadraticCurveTo(-hw * 0.48, ridgeH * 0.08, -hw - overhangX * 0.55, -0.26);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: totalLen,
    bevelEnabled: true,
    bevelSegments: 1,
    curveSegments: 8,
    bevelSize: 0.035,
    bevelThickness: 0.035
  });
  geo.translate(0, 0, -totalLen * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solid triangular gable-end infill wall that seats inside a concave gable roof.
 */
function createGableInfillGeo(spanW: number, ridgeH: number, thickness: number): THREE.ExtrudeGeometry {
  const hw = spanW * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -0.05);
  shape.lineTo(hw, -0.05);
  shape.quadraticCurveTo(hw * 0.5, ridgeH * 0.2, 0, ridgeH - 0.08);
  shape.quadraticCurveTo(-hw * 0.5, ridgeH * 0.2, -hw, -0.05);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 6
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom flared concave hipped roof geometry (replaces plain 4-sided ConeGeometry).
 * Eaves rest at y = -0.12 with overhang; ridge runs along the longer horizontal axis.
 */
export function createHippedRoofGeo(
  width: number,
  depth: number,
  height: number,
  overhangX = 0.45,
  overhangZ = 0.45
): THREE.BufferGeometry {
  const hw = width * 0.5 + overhangX;
  const hd = depth * 0.5 + overhangZ;
  const ridgeAlongX = hw >= hd;
  const ridgeHalf = ridgeAlongX ? Math.max(0.2, hw - hd * 0.82) : Math.max(0.2, hd - hw * 0.82);

  const rings = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringPoints = (t: number): Array<[number, number, number]> => {
    // Concave flare curve: steeper near ridge, graceful flared eaves at t=0
    const s = 1 - t;
    const flare = Math.pow(s, 1.32);
    const y = THREE.MathUtils.lerp(-0.14, height, t);
    const rx = ridgeAlongX ? THREE.MathUtils.lerp(ridgeHalf, hw, flare) : hw * flare;
    const rz = ridgeAlongX ? hd * flare : THREE.MathUtils.lerp(ridgeHalf, hd, flare);
    return [
      [-rx, y, -rz],
      [rx, y, -rz],
      [rx, y, rz],
      [-rx, y, rz]
    ];
  };

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const pts = ringPoints(t);
    for (let c = 0; c < 4; c++) {
      const [x, y, z] = pts[c];
      positions.push(x, y, z);
      uvs.push(c * 0.5, t);
    }
  }

  // Side slopes (4 quads per ring, duplicated verts avoided via shared indices for crisp shading below via toNonIndexed)
  for (let r = 0; r < rings; r++) {
    const rowA = r * 4;
    const rowB = (r + 1) * 4;
    for (let c = 0; c < 4; c++) {
      const nc = (c + 1) % 4;
      indices.push(rowA + c, rowB + c, rowA + nc);
      indices.push(rowA + nc, rowB + c, rowB + nc);
    }
  }
  // Underside soffit cap
  const baseIdx = positions.length / 3;
  positions.push(-hw, -0.14, -hd, hw, -0.14, -hd, hw, -0.14, hd, -hw, -0.14, hd);
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  indices.push(baseIdx + 0, baseIdx + 1, baseIdx + 2, baseIdx + 0, baseIdx + 2, baseIdx + 3);

  // Build non-indexed so each roof slope catches crisp sunset/twilight rim light
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);
  const geo = indexed.toNonIndexed();
  indexed.dispose();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled stone voussoir arch ring (rounded or Gothic pointed), extruded along Z (centered on Z=0).
 * Springline sits at y=0, opening spans [-innerRadius, +innerRadius].
 */
export function createVoussoirArchGeo(
  innerRadius: number,
  outerRadius: number,
  depth: number,
  segments = 8,
  pointed = false
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const samplePoint = (t: number, r: number): [number, number] => {
    const angle = Math.PI * (1 - t); // left (PI) -> top (PI/2) -> right (0)
    const x = Math.cos(angle) * r;
    const baseY = Math.sin(angle) * r;
    const y = pointed ? baseY + Math.pow(Math.sin(angle), 2.1) * r * 0.28 : baseY;
    return [x, y];
  };

  const [ox0, oy0] = samplePoint(0, outerRadius);
  shape.moveTo(ox0, oy0);
  for (let i = 1; i <= segments; i++) {
    const [x, y] = samplePoint(i / segments, outerRadius);
    shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const [x, y] = samplePoint(i / segments, innerRadius);
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: Math.min(0.035, (outerRadius - innerRadius) * 0.14),
    bevelThickness: Math.min(0.035, depth * 0.12)
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Turned medieval wooden post (`LatheGeometry`) with flared plinth base, waist rings & capital collar.
 */
export function createTurnedPostGeo(height: number, baseRadius = 0.08): THREE.LatheGeometry {
  const h = height;
  const r = baseRadius;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 1.4, 0),
    new THREE.Vector2(r * 1.38, h * 0.06),
    new THREE.Vector2(r * 1.05, h * 0.1),
    new THREE.Vector2(r * 0.88, h * 0.16),
    new THREE.Vector2(r * 1.15, h * 0.36),
    new THREE.Vector2(r * 0.78, h * 0.42),
    new THREE.Vector2(r * 0.82, h * 0.78),
    new THREE.Vector2(r * 1.18, h * 0.84),
    new THREE.Vector2(r * 0.9, h * 0.9),
    new THREE.Vector2(r * 1.28, h * 0.96),
    new THREE.Vector2(r * 1.28, h),
    new THREE.Vector2(0, h)
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved/bowed fabric canopy strip (`ExtrudeGeometry`) running along Z (depth) with slight medieval arch & droop.
 */
export function createCurvedCanopyGeo(
  stripWidth: number,
  depth: number,
  archHeight = 0.24,
  thickness = 0.065
): THREE.ExtrudeGeometry {
  const hd = depth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hd, -0.05);
  shape.quadraticCurveTo(0, archHeight, hd, -0.05);
  shape.lineTo(hd, -0.05 - thickness);
  shape.quadraticCurveTo(0, archHeight - thickness, -hd, -0.05 - thickness);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: stripWidth,
    bevelEnabled: false,
    curveSegments: 8
  });
  geo.translate(0, 0, -stripWidth * 0.5);
  // Rotate so strip depth runs along Z and strip width runs along X
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Hanging scalloped cloth valance trim (`ExtrudeGeometry`) spanning `width` along X.
 */
export function createScallopedValanceGeo(
  width: number,
  dropHeight = 0.24,
  scallops = 6,
  thickness = 0.032
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const sw = width / scallops;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, -dropHeight * 0.4);
  for (let i = scallops - 1; i >= 0; i--) {
    const xR = -hw + (i + 1) * sw;
    const xL = -hw + i * sw;
    const xMid = (xL + xR) * 0.5;
    shape.quadraticCurveTo(xMid, -dropHeight * 1.15, xL, -dropHeight * 0.4);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 5
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Battered trapezoidal stone plinth geometry extruded along X (`length` wide along X, `thickness` along Z).
 */
function createBatteredPlinthGeo(length: number, height: number, bottomThickness: number, topThickness: number): THREE.ExtrudeGeometry {
  const hb = bottomThickness * 0.5;
  const ht = topThickness * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hb, 0);
  shape.lineTo(hb, 0);
  shape.lineTo(ht, height);
  shape.lineTo(-ht, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false
  });
  geo.translate(0, 0, -length * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  // Re-project UVs horizontally by world-aligned face axis so brick courses run level
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const tile = 2.4;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny > nx && ny > nz) {
      uv.setXY(i, x / tile, z / tile);
    } else if (nz >= nx) {
      uv.setXY(i, x / tile, y / tile);
    } else {
      uv.setXY(i, z / tile, y / tile);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Shared helper to attach a mullioned lit medieval window onto a wall group.
 * Positioned in wall-local coords with +Z pointing outward.
 */
function addMullionedWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  frameMat: THREE.Material,
  sillMat: THREE.Material,
  glowMat: THREE.Material,
  arched = false
): void {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;

  const frameDepth = 0.1;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.82, 0.05), glowMat);
  glass.position.z = 0.015;
  wg.add(glass);

  // Outer recessed surround bars
  const barT = Math.max(0.06, w * 0.12);
  const topBar = markShadow(new THREE.Mesh(new THREE.BoxGeometry(w, barT, frameDepth), frameMat));
  topBar.position.set(0, h * 0.44, 0.03);
  const botBar = markShadow(new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, barT * 1.15, frameDepth + 0.1), sillMat));
  botBar.position.set(0, -h * 0.46, 0.07);
  const sideL = markShadow(new THREE.Mesh(new THREE.BoxGeometry(barT, h, frameDepth), frameMat));
  sideL.position.set(-w * 0.44, 0, 0.03);
  const sideR = sideL.clone();
  sideR.position.x = w * 0.44;
  wg.add(topBar, botBar, sideL, sideR);

  // Cross mullions
  const mulV = new THREE.Mesh(new THREE.BoxGeometry(0.045, h * 0.84, 0.075), frameMat);
  mulV.position.z = 0.04;
  const mulH = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.045, 0.075), frameMat);
  mulH.position.set(0, h * 0.06, 0.04);
  wg.add(mulV, mulH);

  if (arched) {
    const hood = markShadow(new THREE.Mesh(createVoussoirArchGeo(w * 0.34, w * 0.56, 0.11, 5, true), sillMat));
    hood.position.set(0, h * 0.36, 0.04);
    wg.add(hood);
  }

  parent.add(wg);
}

// ---------------------------------------------------------------------------
// 1. Curtain Wall Segment
// ---------------------------------------------------------------------------

export interface CurtainWallOptions {
  length: number;
  height: number;
  thickness: number;
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  capStoneMat?: THREE.Material;
  axis?: 'x' | 'z';
  buttressSpacing?: number;
  merlonSpacing?: number;
  buttressSide?: 'front' | 'back' | 'both' | 'none';
  hasMerlons?: boolean;
  hasMachicolations?: boolean;
  hasWalkway?: boolean;
  hasRecessedBays?: boolean;
}

/**
 * Builds a sculpted medieval stone curtain wall segment with battered plinth base,
 * recessed inner bays, stepped beveled Gothic buttresses, overhanging corbelled
 * machicolations, sentry walkway ledge, and stepped crenellated merlons with capstones.
 * Bottom sits cleanly at y = 0; length matches exact end-to-end span.
 */
export function createCurtainWallSegment(opts: CurtainWallOptions): THREE.Group {
  const {
    length,
    height,
    thickness,
    stoneMat,
    darkStoneMat,
    capStoneMat = stoneMat,
    axis = 'x',
    buttressSpacing = 6.2,
    merlonSpacing = 2.6,
    buttressSide = 'both',
    hasMerlons = true,
    hasMachicolations = true,
    hasWalkway = true,
    hasRecessedBays = true
  } = opts;

  const group = new THREE.Group();
  group.name = 'curtainWallSegment';
  group.userData.archType = 'curtain_wall';

  const body = new THREE.Group();

  const plinthH = Math.min(0.92, height * 0.23);
  const parapetH = Math.min(0.58, height * 0.15);
  const coreH = Math.max(0.6, height - plinthH - parapetH * 0.4);
  const coreTop = plinthH + coreH;

  // Battered stone plinth base
  const plinth = markShadow(
    new THREE.Mesh(
      createBatteredPlinthGeo(length, plinthH, thickness * 1.24, thickness * 1.02),
      darkStoneMat
    )
  );
  body.add(plinth);

  // Main recessed curtain core
  const coreGeo = new THREE.BoxGeometry(length, coreH, thickness * 0.9);
  const core = markShadow(new THREE.Mesh(coreGeo, darkStoneMat));
  core.position.y = plinthH + coreH * 0.5;
  body.add(core);

  // Horizontal stringcourse belt near plinth top
  const belt = markShadow(new THREE.Mesh(new THREE.BoxGeometry(length + 0.04, 0.18, thickness * 1.06), stoneMat));
  belt.position.y = plinthH + 0.06;
  body.add(belt);

  // Recessed bay piers & shadow panels for Twilight Princess masonry depth
  const bayCount = Math.max(2, Math.round(length / Math.max(4.5, buttressSpacing)));
  const actualSpacing = length / bayCount;

  if (hasRecessedBays && length >= 4.0) {
    const pierGeo = new THREE.BoxGeometry(0.46, coreH, thickness * 1.02);
    for (let i = 0; i <= bayCount; i++) {
      const px = -length * 0.5 + i * actualSpacing;
      // Keep outer ends tight against adjoining towers
      const insetX = i === 0 ? 0.26 : i === bayCount ? -0.26 : 0;
      const pier = markShadow(new THREE.Mesh(pierGeo, stoneMat));
      pier.position.set(px + insetX, plinthH + coreH * 0.5, 0);
      body.add(pier);
    }
  }

  // Stepped beveled Gothic buttresses
  if (buttressSide !== 'none' && length >= 5.0) {
    const butH = Math.max(1.5, coreTop - 0.35);
    const butW = Math.min(0.9, Math.max(0.55, thickness * 0.56));
    const butD = Math.min(1.0, Math.max(0.52, thickness * 0.62));
    const butGeo = createSteppedButtressGeo(butW, butH, butD);
    // Rotate so +X protrusion faces +Z (front) or -Z (back)
    const sides: number[] =
      buttressSide === 'both' ? [1, -1] : buttressSide === 'front' ? [1] : [-1];

    const stepCount = Math.max(1, bayCount - 1);
    for (let i = 1; i <= stepCount; i++) {
      const bx = -length * 0.5 + i * actualSpacing;
      for (const s of sides) {
        const b = markShadow(new THREE.Mesh(butGeo, stoneMat));
        b.position.set(bx, 0, s * thickness * 0.42);
        b.rotation.y = s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        body.add(b);
      }
    }
  }

  // Walkway ledge / upper parapet stringcourse
  const parapetY = coreTop - 0.1;
  const ledgeD = hasWalkway ? thickness * 1.2 : thickness * 1.08;
  const ledge = markShadow(new THREE.Mesh(new THREE.BoxGeometry(length + 0.08, 0.22, ledgeD), stoneMat));
  ledge.position.set(0, parapetY, hasWalkway ? -thickness * 0.05 : 0);
  body.add(ledge);

  // Overhanging breastwork cornice band
  const breast = markShadow(
    new THREE.Mesh(new THREE.BoxGeometry(length, parapetH, thickness * 1.12), stoneMat)
  );
  breast.position.y = parapetY + 0.11 + parapetH * 0.5;
  body.add(breast);

  // Corbelled machicolations beneath parapet overhang
  if (hasMachicolations) {
    const corbelSpacing = Math.max(1.35, Math.min(2.2, length / Math.max(2, Math.round(length / 1.8))));
    const corbelCount = Math.max(2, Math.floor(length / corbelSpacing));
    const corbelGeo = new THREE.BoxGeometry(0.28, 0.34, thickness * 1.28);
    const corbelLowerGeo = new THREE.BoxGeometry(0.22, 0.24, thickness * 1.14);
    for (let i = 0; i < corbelCount; i++) {
      const cx = -length * 0.5 + ((i + 0.5) / corbelCount) * length;
      const cTop = markShadow(new THREE.Mesh(corbelGeo, darkStoneMat), true, true);
      cTop.position.set(cx, parapetY - 0.24, 0);
      const cBot = markShadow(new THREE.Mesh(corbelLowerGeo, darkStoneMat), false, true);
      cBot.position.set(cx, parapetY - 0.46, 0);
      body.add(cTop, cBot);
    }
  }

  // Stepped crenellated merlons with beveled capstones
  if (hasMerlons) {
    const merlonH = 0.72;
    const merlonW = Math.min(1.26, merlonSpacing * 0.52);
    const merlonD = thickness * 1.14;
    const merlonBaseY = parapetY + 0.11 + parapetH;
    const merlonGeo = new THREE.BoxGeometry(merlonW, merlonH, merlonD);
    const capGeo = new THREE.BoxGeometry(merlonW + 0.16, 0.16, merlonD + 0.16);

    const count = Math.max(2, Math.floor((length - 0.6) / merlonSpacing));
    const span = length - 1.2;
    for (let i = 0; i < count; i++) {
      const mx = count === 1 ? 0 : -span * 0.5 + (i / (count - 1)) * span;
      const m = markShadow(new THREE.Mesh(merlonGeo, stoneMat));
      m.position.set(mx, merlonBaseY + merlonH * 0.5, 0);
      const cap = markShadow(new THREE.Mesh(capGeo, capStoneMat));
      cap.position.set(mx, merlonBaseY + merlonH + 0.08, 0);
      body.add(m, cap);
    }
  }

  if (axis === 'z') {
    body.rotation.y = Math.PI * 0.5;
  }
  group.add(body);
  return group;
}

// ---------------------------------------------------------------------------
// 2. Castle Tower / Corner Watchtower
// ---------------------------------------------------------------------------

export interface CastleTowerOptions {
  radius: number;
  height: number;
  roofHeight?: number;
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  roofMat: THREE.Material;
  windowGlowMat?: THREE.Material;
  metalMat?: THREE.Material;
  goldMat?: THREE.Material;
  bannerColor?: string;
  bannerMat?: THREE.Material;
  bannerAngle?: number;
  radialSegments?: number;
  hasSpire?: boolean;
  hasBanner?: boolean;
  hasPennant?: boolean;
  windowAngle?: number;
  windowCount?: number;
  pilasterCount?: number;
}

/**
 * Builds a sculpted medieval watchtower / corner tower with battered flared plinth,
 * tapered masonry drum, chamfered vertical pilaster ribs, recessed mullioned lit lancet
 * windows, projecting corbelled parapet ring with battlements, flared conical slate spire,
 * finial, and optional hanging banner / spire pennant.
 */
export function createCastleTower(opts: CastleTowerOptions): THREE.Group {
  const {
    radius,
    height,
    roofHeight = radius * 1.75,
    stoneMat,
    darkStoneMat,
    roofMat,
    windowGlowMat,
    metalMat,
    goldMat,
    bannerColor = '#7c242b',
    bannerMat,
    bannerAngle = 0,
    radialSegments = 12,
    hasSpire = true,
    hasBanner = false,
    hasPennant = true,
    windowAngle = 0,
    windowCount = 2,
    pilasterCount = 4
  } = opts;

  const group = new THREE.Group();
  group.name = 'castleTower';
  group.userData.archType = 'castle_tower';

  const plinthH = Math.min(1.45, height * 0.22);
  const parapetH = Math.min(0.68, height * 0.12);
  const drumH = Math.max(2.0, height - plinthH);

  // Flared octagonal/faceted stone base plinth
  const plinth = markShadow(
    new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.04, radius * 1.24, plinthH, radialSegments),
      darkStoneMat
    )
  );
  plinth.position.y = plinthH * 0.5;
  group.add(plinth);

  // Tapered main masonry drum
  const drum = markShadow(
    new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, drumH, radialSegments),
      stoneMat
    )
  );
  drum.position.y = plinthH + drumH * 0.5;
  group.add(drum);

  // Mid-height dressed stone belt course
  const belt = markShadow(
    new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.05, radius * 1.05, 0.22, radialSegments),
      darkStoneMat
    )
  );
  belt.position.y = plinthH + drumH * 0.42;
  group.add(belt);

  // Vertical chamfered pilaster ribs for crisp Gothic silhouette lines
  if (pilasterCount > 0) {
    const pilasterGeo = new THREE.BoxGeometry(Math.max(0.24, radius * 0.2), drumH * 0.96, Math.max(0.24, radius * 0.2));
    for (let i = 0; i < pilasterCount; i++) {
      const a = windowAngle + Math.PI / pilasterCount + (i / pilasterCount) * Math.PI * 2;
      const px = Math.sin(a) * radius * 0.96;
      const pz = Math.cos(a) * radius * 0.96;
      const rib = markShadow(new THREE.Mesh(pilasterGeo, darkStoneMat));
      rib.position.set(px, plinthH + drumH * 0.48, pz);
      rib.rotation.y = a;
      group.add(rib);
    }
  }

  // Arched mullioned lit lancet / arrow-slit windows with deep sills
  if (windowGlowMat && windowCount > 0) {
    const frameMat = metalMat ?? darkStoneMat;
    const winW = Math.max(0.32, radius * 0.24);
    const winH = Math.max(0.76, radius * 0.52);
    const winY = plinthH + drumH * 0.58;
    for (let i = 0; i < windowCount; i++) {
      const a = windowAngle + (i / windowCount) * Math.PI * 2;
      const wx = Math.sin(a) * radius * 0.96;
      const wz = Math.cos(a) * radius * 0.96;
      addMullionedWindow(group, wx, winY, wz, a, winW, winH, frameMat, darkStoneMat, windowGlowMat, true);
    }
  }

  // Corbelled parapet overhang ring + stepped crenellations
  const corbelRingY = height - parapetH * 0.25;
  const corbelCount = Math.max(8, Math.min(12, Math.round(radius * 5.2)));
  const corbelGeo = new THREE.BoxGeometry(0.26, 0.36, 0.34);
  const merlonGeo = new THREE.BoxGeometry(Math.max(0.46, radius * 0.38), 0.46, 0.26);
  const merlonCapGeo = new THREE.BoxGeometry(Math.max(0.56, radius * 0.44), 0.12, 0.34);
  for (let i = 0; i < corbelCount; i++) {
    const a = (i / corbelCount) * Math.PI * 2;
    const c = markShadow(new THREE.Mesh(corbelGeo, darkStoneMat), false, true);
    c.position.set(Math.sin(a) * radius * 1.04, corbelRingY - 0.16, Math.cos(a) * radius * 1.04);
    c.rotation.y = a;
    group.add(c);

    if (i % 2 === 0) {
      const m = markShadow(new THREE.Mesh(merlonGeo, stoneMat), true, true);
      m.position.set(Math.sin(a) * radius * 1.04, height + 0.46, Math.cos(a) * radius * 1.04);
      m.rotation.y = a;
      const mc = markShadow(new THREE.Mesh(merlonCapGeo, darkStoneMat), false, true);
      mc.position.set(Math.sin(a) * radius * 1.04, height + 0.72, Math.cos(a) * radius * 1.04);
      mc.rotation.y = a;
      group.add(m, mc);
    }
  }

  const parapet = markShadow(
    new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.15, radius * 1.02, parapetH, radialSegments),
      darkStoneMat
    )
  );
  parapet.position.y = height + parapetH * 0.1;
  group.add(parapet);

  // Flared conical slate-shingle roof + turned finial + optional pennant
  if (hasSpire) {
    const spireBaseY = height + parapetH * 0.55;
    const spire = markShadow(
      new THREE.Mesh(
        createFlaredSpireRoofGeo(radius * 1.1, roofHeight, Math.max(10, radialSegments), 1.18),
        roofMat
      )
    );
    spire.position.y = spireBaseY;
    group.add(spire);

    const finialMat = goldMat ?? metalMat ?? darkStoneMat;
    const finialPts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.11, 0.12),
      new THREE.Vector2(0.045, 0.34),
      new THREE.Vector2(0.095, 0.55),
      new THREE.Vector2(0.02, 1.1),
      new THREE.Vector2(0.0, 1.16)
    ];
    const finial = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 8), finialMat);
    finial.position.y = spireBaseY + roofHeight - 0.1;
    group.add(finial);

    if (hasPennant) {
      const pMat = bannerMat ?? makeTwilightMat(bannerColor, { side: THREE.DoubleSide, roughness: 0.8 });
      const pennantShape = new THREE.Shape();
      pennantShape.moveTo(0, 0.22);
      pennantShape.lineTo(0.82, 0.08);
      pennantShape.lineTo(0.56, 0.0);
      pennantShape.lineTo(0.84, -0.1);
      pennantShape.lineTo(0, -0.2);
      pennantShape.closePath();
      const pennant = new THREE.Mesh(new THREE.ShapeGeometry(pennantShape), pMat);
      pennant.position.set(0.02, spireBaseY + roofHeight + 0.72, 0);
      pennant.rotation.y = bannerAngle;
      group.add(pennant);
    }
  }

  // Optional hanging medieval tapestry banner draped on the drum face
  if (hasBanner) {
    const bMat = bannerMat ?? makeTwilightMat(bannerColor, { side: THREE.DoubleSide, roughness: 0.8 });
    const bw = Math.min(1.05, radius * 0.62);
    const bh = Math.min(2.35, drumH * 0.55);
    const bShape = new THREE.Shape();
    bShape.moveTo(-bw * 0.5, bh * 0.5);
    bShape.lineTo(bw * 0.5, bh * 0.5);
    bShape.lineTo(bw * 0.5, -bh * 0.28);
    bShape.lineTo(0, -bh * 0.5);
    bShape.lineTo(-bw * 0.5, -bh * 0.28);
    bShape.closePath();

    const banner = new THREE.Mesh(new THREE.ShapeGeometry(bShape), bMat);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, bw + 0.22, 6), metalMat ?? darkStoneMat);
    bar.rotation.z = Math.PI * 0.5;
    bar.position.y = bh * 0.5;

    const holder = new THREE.Group();
    holder.rotation.y = bannerAngle;
    const dist = radius * 1.08;
    banner.position.set(0, plinthH + drumH * 0.48, dist);
    bar.position.set(0, plinthH + drumH * 0.48 + bh * 0.5, dist);
    holder.add(banner, bar);
    group.add(holder);
  }

  return group;
}

// ---------------------------------------------------------------------------
// 3. Arched Stone Gateway
// ---------------------------------------------------------------------------

export interface ArchedGatewayOptions {
  openingWidth: number;
  openingHeight?: number;
  depth: number;
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  woodMat?: THREE.Material;
  darkWoodMat?: THREE.Material;
  ironMat?: THREE.Material;
  bannerColor?: string;
  archStyle?: 'pointed' | 'rounded';
  hasSidePilasters?: boolean;
  hasPortcullis?: boolean;
  hasOpenGateDoors?: boolean;
  hasParapetCrest?: boolean;
}

/**
 * Builds a sculpted arched stone gateway span with beveled voussoir arch ring,
 * protruding keystone, side pilasters, machicolated parapet lintel crest, optional
 * raised portcullis, and recessed open timber gate doors.
 * Passable opening |x| <= openingWidth/2 stays 100% unobstructed from y=0 to crown!
 */
export function createArchedGateway(opts: ArchedGatewayOptions): THREE.Group {
  const {
    openingWidth,
    openingHeight = 4.6,
    depth,
    stoneMat,
    darkStoneMat,
    woodMat,
    darkWoodMat = woodMat,
    ironMat,
    bannerColor,
    archStyle = 'pointed',
    hasSidePilasters = true,
    hasPortcullis = false,
    hasOpenGateDoors = false,
    hasParapetCrest = true
  } = opts;

  const group = new THREE.Group();
  group.name = 'archedGateway';
  group.userData.archType = 'arched_gateway';

  const halfOpen = openingWidth * 0.5;
  const pointed = archStyle === 'pointed';
  const archThickness = Math.max(0.45, Math.min(0.75, openingWidth * 0.12));
  const innerR = halfOpen;
  const outerR = innerR + archThickness;
  // Cap arch rise so gateways spanning very wide openings (e.g. Dawnport west arch 10u+) remain balanced
  const rawRise = pointed ? innerR * 1.28 : innerR;
  const maxRise = Math.min(rawRise, openingHeight * 0.55);
  const archScaleY = rawRise > 0.01 ? maxRise / rawRise : 1;
  const springY = Math.max(1.2, openingHeight - maxRise);

  // Side beveled stone pilasters framing the opening
  const pilasterW = Math.max(0.72, Math.min(1.15, depth * 0.58));
  if (hasSidePilasters) {
    for (const s of [-1, 1] as const) {
      const px = s * (halfOpen + pilasterW * 0.5);
      const base = markShadow(
        new THREE.Mesh(new THREE.BoxGeometry(pilasterW + 0.24, 0.68, depth + 0.28), darkStoneMat)
      );
      base.position.set(px, 0.34, 0);
      const shaft = markShadow(
        new THREE.Mesh(new THREE.BoxGeometry(pilasterW, springY + 0.6, depth), stoneMat)
      );
      shaft.position.set(px, (springY + 0.6) * 0.5, 0);
      const cap = markShadow(
        new THREE.Mesh(new THREE.BoxGeometry(pilasterW + 0.22, 0.32, depth + 0.24), darkStoneMat)
      );
      cap.position.set(px, springY, 0);
      group.add(base, shaft, cap);
    }
  }

  // Sculpted stone voussoir arch ring (scaled vertically if wide span)
  const archGeo = createVoussoirArchGeo(innerR, outerR, depth + 0.12, 10, pointed);
  const arch = markShadow(new THREE.Mesh(archGeo, stoneMat));
  arch.position.y = springY;
  arch.scale.y = archScaleY;
  group.add(arch);

  // Protruding carved keystone wedge at arch crown (front & back faces)
  const crownY = springY + outerR * (pointed ? 1.28 : 1.0) * archScaleY - archThickness * 0.42;
  const keystoneGeo = new THREE.BoxGeometry(Math.max(0.48, archThickness * 0.92), archThickness * 1.28, depth + 0.36);
  const keystone = markShadow(new THREE.Mesh(keystoneGeo, darkStoneMat));
  keystone.position.set(0, crownY, 0);
  group.add(keystone);

  // Upper lintel bridge & spandrel wall spanning cleanly above the arch crown
  const lintelW = openingWidth + (hasSidePilasters ? pilasterW * 2.0 : archThickness * 2.0);
  const lintelH = Math.max(0.72, archThickness * 1.45);
  const lintelY = crownY + lintelH * 0.46;
  const lintel = markShadow(new THREE.Mesh(new THREE.BoxGeometry(lintelW, lintelH, depth + 0.16), stoneMat));
  lintel.position.set(0, lintelY, 0);
  group.add(lintel);

  // Machicolated parapet crest & stepped merlons
  if (hasParapetCrest) {
    const corniceY = lintelY + lintelH * 0.5;
    const cornice = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(lintelW + 0.24, 0.2, depth + 0.36), darkStoneMat)
    );
    cornice.position.set(0, corniceY + 0.1, 0);
    group.add(cornice);

    const corbelCount = Math.max(4, Math.round(lintelW / 1.35));
    const corbelGeo = new THREE.BoxGeometry(0.24, 0.28, depth + 0.42);
    for (let i = 0; i < corbelCount; i++) {
      const cx = -lintelW * 0.46 + (i / (corbelCount - 1)) * lintelW * 0.92;
      const c = markShadow(new THREE.Mesh(corbelGeo, darkStoneMat), false, true);
      c.position.set(cx, corniceY - 0.14, 0);
      group.add(c);
    }

    const merlonCount = Math.max(3, Math.round(lintelW / 1.9));
    const merlonGeo = new THREE.BoxGeometry(0.86, 0.56, depth + 0.2);
    const mCapGeo = new THREE.BoxGeometry(1.0, 0.14, depth + 0.3);
    for (let i = 0; i < merlonCount; i++) {
      const mx = merlonCount === 1 ? 0 : -lintelW * 0.42 + (i / (merlonCount - 1)) * lintelW * 0.84;
      const m = markShadow(new THREE.Mesh(merlonGeo, stoneMat));
      m.position.set(mx, corniceY + 0.48, 0);
      const mc = markShadow(new THREE.Mesh(mCapGeo, darkStoneMat), false, true);
      mc.position.set(mx, corniceY + 0.82, 0);
      group.add(m, mc);
    }
  }

  // Raised iron portcullis (high above walkable passage clearance)
  if (hasPortcullis && ironMat) {
    const portY = Math.max(springY + 0.65, openingHeight - 0.85);
    const barSpan = Math.min(openingWidth - 0.8, 5.2);
    const barCount = Math.max(5, Math.round(barSpan / 0.62));
    const barGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.35, 6);
    const spikeGeo = new THREE.ConeGeometry(0.06, 0.26, 5);
    for (let i = 0; i < barCount; i++) {
      const bx = -barSpan * 0.5 + (i / (barCount - 1)) * barSpan;
      const bar = new THREE.Mesh(barGeo, ironMat);
      bar.position.set(bx, portY + 0.55, 0.28);
      const spike = new THREE.Mesh(spikeGeo, ironMat);
      spike.rotation.x = Math.PI;
      spike.position.set(bx, portY - 0.22, 0.28);
      group.add(bar, spike);
    }
    for (const hy of [portY + 0.12, portY + 0.72]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(barSpan + 0.4, 0.085, 0.085), ironMat);
      cross.position.set(0, hy, 0.28);
      group.add(cross);
    }
  }

  // Swung-open recessed timber gate doors pinned flush against inner reveals (keeps opening 100% open!)
  if (hasOpenGateDoors && (darkWoodMat ?? woodMat)) {
    const doorMat = darkWoodMat ?? woodMat!;
    const hingeMat = ironMat ?? darkStoneMat;
    const doorH = Math.max(2.2, springY + 0.25);
    const doorLeafW = Math.min(1.6, depth * 0.72);
    for (const s of [-1, 1] as const) {
      const leaf = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH, doorLeafW), doorMat));
      leaf.position.set(s * (halfOpen - 0.09), doorH * 0.5, -depth * 0.1);
      group.add(leaf);
      for (const hy of [0.55, doorH * 0.5, doorH - 0.55]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, doorLeafW * 0.85), hingeMat);
        strap.position.set(s * (halfOpen - 0.09), hy, -depth * 0.1);
        group.add(strap);
      }
    }
  }

  // Optional decorative crest banner centered above keystone
  if (bannerColor) {
    const bMat = makeTwilightMat(bannerColor, { side: THREE.DoubleSide, roughness: 0.82 });
    const shape = new THREE.Shape();
    shape.moveTo(-0.48, 0.65);
    shape.lineTo(0.48, 0.65);
    shape.lineTo(0.48, -0.35);
    shape.lineTo(0, -0.68);
    shape.lineTo(-0.48, -0.35);
    shape.closePath();
    const banner = new THREE.Mesh(new THREE.ShapeGeometry(shape), bMat);
    banner.position.set(0, lintelY + 0.05, depth * 0.5 + 0.2);
    group.add(banner);
  }

  return group;
}

// ---------------------------------------------------------------------------
// 4. Timber-Framed Medieval Building (Bank, Tavern, Cottages, Guildhall)
// ---------------------------------------------------------------------------

export interface TimberFramedBuildingOptions {
  width: number;
  depth: number;
  height: number;
  stories?: 1 | 2;
  roofStyle?: BuildingRoofStyle;
  roofHeight?: number;
  doorSide?: BuildingSide;
  doorOffset?: number;
  hasChimney?: boolean;
  chimneySide?: -1 | 1;
  hasAwning?: boolean;
  hasWindows?: boolean;
  hasJetty?: boolean;
  wallStyle?: 'timber_plaster' | 'dressed_stone';
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  plasterMat: THREE.Material;
  timberMat: THREE.Material;
  darkTimberMat?: THREE.Material;
  roofMat: THREE.Material;
  ironMat?: THREE.Material;
  windowGlowMat?: THREE.Material;
  plasterTint?: string;
}

/**
 * Builds a sculpted Tudor-style half-timbered (or dressed-stone guildhall) building
 * with battered stone plinth, arched recessed plank doorway with iron hinges,
 * cantilevered/jettied upper story supported by carved corbel brackets, diagonal
 * oak half-timber framing, mullioned lit windows, deep-eaves concave gable/hipped
 * roof with ridge beam & bargeboards, and corbelled stone chimney stack.
 * Base rests cleanly at y = 0; footprint matches (width x depth).
 */
export function createTimberFramedBuilding(opts: TimberFramedBuildingOptions): THREE.Group {
  const {
    width,
    depth,
    height,
    stories = height >= 3.3 ? 2 : 1,
    roofStyle = 'gable',
    roofHeight,
    doorSide = 'front',
    doorOffset = 0,
    hasChimney = false,
    chimneySide = -1,
    hasAwning = false,
    hasWindows = true,
    hasJetty = stories === 2,
    wallStyle = 'timber_plaster',
    stoneMat,
    darkStoneMat,
    plasterMat,
    timberMat,
    darkTimberMat = timberMat,
    roofMat,
    ironMat,
    windowGlowMat,
    plasterTint
  } = opts;

  const group = new THREE.Group();
  group.name = 'timberFramedBuilding';
  group.userData.archType = 'timber_building';

  const bodyMat = plasterTint
    ? makeTwilightMat(plasterTint, { roughness: 0.88 })
    : wallStyle === 'dressed_stone'
      ? stoneMat
      : plasterMat;
  const beamMat = wallStyle === 'dressed_stone' ? darkStoneMat : darkTimberMat;
  const hardwareMat = ironMat ?? darkStoneMat;

  // Battered stone foundation plinth with projecting cap ledge
  const plinthH = Math.min(0.85, Math.max(0.55, height * 0.2));
  const plinth = markShadow(
    new THREE.Mesh(
      createBatteredPlinthGeo(width + 0.14, plinthH, depth + 0.22, depth + 0.04),
      darkStoneMat
    )
  );
  group.add(plinth);
  const plinthCap = markShadow(
    new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.12, depth + 0.16), stoneMat)
  );
  plinthCap.position.y = plinthH + 0.04;
  group.add(plinthCap);

  const wallStartY = plinthH + 0.1;
  const usableH = Math.max(2.0, height - plinthH);
  const lowerH = stories === 2 ? usableH * 0.48 : usableH;
  const upperH = stories === 2 ? usableH - lowerH : 0;

  // Ground story walls
  const lowerW = width - 0.18;
  const lowerD = depth - 0.18;
  const lowerBody = markShadow(new THREE.Mesh(new THREE.BoxGeometry(lowerW, lowerH, lowerD), wallStyle === 'timber_plaster' && stories === 2 ? stoneMat : bodyMat));
  lowerBody.position.y = wallStartY + lowerH * 0.5;
  group.add(lowerBody);

  // Upper story (jettied/cantilevered slightly outward on Tudor buildings!)
  const jettyOut = stories === 2 && hasJetty && wallStyle === 'timber_plaster' ? 0.22 : 0;
  const upperW = lowerW + jettyOut * 2;
  const upperD = lowerD + jettyOut * 2;
  const upperBaseY = wallStartY + lowerH;
  const topWallY = upperBaseY + upperH;

  if (stories === 2) {
    const upperBody = markShadow(new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), bodyMat));
    upperBody.position.y = upperBaseY + upperH * 0.5;
    group.add(upperBody);

    // Horizontal jetty girth beam / stringcourse belt
    const belt = markShadow(new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.12, 0.16, upperD + 0.12), beamMat));
    belt.position.y = upperBaseY + 0.04;
    group.add(belt);

    // Carved wooden corbel brackets supporting the cantilevered upper floor
    if (jettyOut > 0) {
      const corbelGeo = new THREE.BoxGeometry(0.14, 0.28, jettyOut + 0.14);
      const numX = Math.max(3, Math.round(lowerW / 1.5));
      for (let i = 0; i < numX; i++) {
        const cx = -lowerW * 0.45 + (i / (numX - 1)) * lowerW * 0.9;
        for (const sz of [-1, 1] as const) {
          const cb = markShadow(new THREE.Mesh(corbelGeo, beamMat), false, true);
          cb.position.set(cx, upperBaseY - 0.14, sz * (lowerD * 0.5 + jettyOut * 0.35));
          group.add(cb);
        }
      }
      const numZ = Math.max(2, Math.round(lowerD / 1.6));
      for (let i = 0; i < numZ; i++) {
        const cz = -lowerD * 0.42 + (i / (numZ - 1)) * lowerD * 0.84;
        for (const sx of [-1, 1] as const) {
          const cb = markShadow(new THREE.Mesh(corbelGeo, beamMat), false, true);
          cb.position.set(sx * (lowerW * 0.5 + jettyOut * 0.35), upperBaseY - 0.14, cz);
          cb.rotation.y = Math.PI * 0.5;
          group.add(cb);
        }
      }
    }
  }

  // Half-timber oak framing OR dressed-stone pilasters
  const frameH = stories === 2 ? upperH : lowerH;
  const frameY0 = stories === 2 ? upperBaseY : wallStartY;
  const fw = stories === 2 ? upperW : lowerW;
  const fd = stories === 2 ? upperD : lowerD;

  // Vertical posts front & back
  const baysX = Math.max(2, Math.min(4, Math.round(fw / 2.2)));
  const postW = wallStyle === 'dressed_stone' ? 0.34 : 0.14;
  const postD = wallStyle === 'dressed_stone' ? 0.24 : 0.11;
  const vPostGeo = new THREE.BoxGeometry(postW, frameH + 0.08, postD);
  for (let i = 0; i <= baysX; i++) {
    const px = -fw * 0.5 + (i / baysX) * fw;
    for (const sz of [-1, 1] as const) {
      const p = markShadow(new THREE.Mesh(vPostGeo, beamMat), true, true);
      p.position.set(px, frameY0 + frameH * 0.5, sz * (fd * 0.5 + postD * 0.22));
      group.add(p);
    }
  }
  // Corner posts on lower story too when 2-story
  if (stories === 2) {
    const lPostGeo = new THREE.BoxGeometry(postW, lowerH + 0.04, postD);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const lp = markShadow(new THREE.Mesh(lPostGeo, beamMat), false, true);
        lp.position.set(sx * lowerW * 0.5, wallStartY + lowerH * 0.5, sz * lowerD * 0.5);
        group.add(lp);
      }
    }
  }

  // Side corner & mid vertical beams
  const sPostGeo = new THREE.BoxGeometry(postD, frameH + 0.08, postW);
  const baysZ = Math.max(1, Math.min(3, Math.round(fd / 2.2)));
  for (let i = 1; i < baysZ; i++) {
    const pz = -fd * 0.5 + (i / baysZ) * fd;
    for (const sx of [-1, 1] as const) {
      const sp = markShadow(new THREE.Mesh(sPostGeo, beamMat), false, true);
      sp.position.set(sx * (fw * 0.5 + postD * 0.22), frameY0 + frameH * 0.5, pz);
      group.add(sp);
    }
  }

  // Eaves top plate beam & diagonal Tudor chevron braces
  const topPlate = markShadow(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.16, 0.16, fd + 0.16), beamMat));
  topPlate.position.y = topWallY - 0.04;
  group.add(topPlate);

  if (wallStyle === 'timber_plaster') {
    const bayW = fw / baysX;
    // Anchor corner-to-corner from bottom of outer post to top of inner post
    const spanX = bayW;
    const spanY = frameH;
    const braceLen = Math.hypot(spanX, spanY) * 0.98;
    const braceAng = Math.atan2(spanX, spanY);
    const braceGeo = new THREE.BoxGeometry(0.09, braceLen, 0.09);
    for (const i of [0, baysX - 1]) {
      const bx = -fw * 0.5 + (i + 0.5) * bayW;
      // Left bay leans up-right (-ang); right bay leans up-left (+ang)
      const tilt = i === 0 ? -braceAng : braceAng;
      for (const sz of [-1, 1] as const) {
        const br = markShadow(new THREE.Mesh(braceGeo, beamMat), false, true);
        br.position.set(bx, frameY0 + frameH * 0.5, sz * (fd * 0.5 + 0.03));
        br.rotation.z = tilt;
        group.add(br);
      }
    }
  }

  // Arched recessed timber doorway on requested wall side
  if (doorSide !== 'none') {
    const dg = new THREE.Group();
    const dH = Math.min(1.9, lowerH + 0.15);
    const dW = Math.min(1.12, Math.max(0.84, width * 0.22));
    if (doorSide === 'front') {
      dg.position.set(doorOffset, wallStartY, lowerD * 0.5);
    } else if (doorSide === 'back') {
      dg.position.set(doorOffset, wallStartY, -lowerD * 0.5);
      dg.rotation.y = Math.PI;
    } else if (doorSide === 'right') {
      dg.position.set(lowerW * 0.5, wallStartY, doorOffset);
      dg.rotation.y = Math.PI * 0.5;
    } else {
      dg.position.set(-lowerW * 0.5, wallStartY, doorOffset);
      dg.rotation.y = -Math.PI * 0.5;
    }

    // Beveled stone arch surround
    const dArch = markShadow(new THREE.Mesh(createVoussoirArchGeo(dW * 0.48, dW * 0.72, 0.22, 6, true), stoneMat));
    dArch.position.set(0, dH * 0.62, 0.08);
    dg.add(dArch);
    for (const s of [-1, 1] as const) {
      const jamb = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, dH * 0.66, 0.22), stoneMat));
      jamb.position.set(s * dW * 0.56, dH * 0.33, 0.08);
      dg.add(jamb);
    }
    // Recessed planked timber door leaf + iron straps + ring pull
    const leaf = markShadow(new THREE.Mesh(new THREE.BoxGeometry(dW * 0.9, dH * 0.82, 0.1), darkTimberMat));
    leaf.position.set(0, dH * 0.41, 0.02);
    dg.add(leaf);
    for (const hy of [dH * 0.22, dH * 0.56]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(dW * 0.72, 0.06, 0.12), hardwareMat);
      strap.position.set(-dW * 0.06, hy, 0.05);
      dg.add(strap);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 5, 8), hardwareMat);
    ring.position.set(dW * 0.26, dH * 0.4, 0.1);
    dg.add(ring);

    if (hasAwning) {
      const awn = markShadow(new THREE.Mesh(new THREE.BoxGeometry(dW + 0.85, 0.1, 0.85), roofMat));
      awn.position.set(0, dH + 0.18, 0.45);
      awn.rotation.x = 0.28;
      dg.add(awn);
      for (const s of [-1, 1] as const) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), darkTimberMat);
        bracket.position.set(s * (dW * 0.55), dH - 0.1, 0.28);
        bracket.rotation.x = -0.68;
        dg.add(bracket);
      }
    }
    group.add(dg);
  }

  // Warm mullioned lit windows on front/back/sides
  if (hasWindows && windowGlowMat) {
    const winFrameMat = beamMat;
    const winY = stories === 2 ? upperBaseY + upperH * 0.54 : wallStartY + lowerH * 0.56;
    const winW = Math.min(0.86, Math.max(0.56, fw * 0.13));
    const winH = Math.min(0.92, Math.max(0.62, frameH * 0.48));
    const frontCount = fw >= 7.0 ? 2 : 1;
    const frontOffsets = frontCount === 2 ? [-fw * 0.28, fw * 0.28] : [doorSide === 'front' ? -fw * 0.26 : 0];
    for (const wx of frontOffsets) {
      if (stories === 1 && doorSide === 'front' && Math.abs(wx - doorOffset) < 0.95) continue;
      addMullionedWindow(group, wx, winY, fd * 0.5 + 0.01, 0, winW, winH, winFrameMat, stoneMat, windowGlowMat, wallStyle === 'dressed_stone');
    }
    // Rear windows
    for (const wx of frontCount === 2 ? [-fw * 0.28, fw * 0.28] : [0]) {
      addMullionedWindow(group, wx, winY, -fd * 0.5 - 0.01, Math.PI, winW, winH, winFrameMat, stoneMat, windowGlowMat, wallStyle === 'dressed_stone');
    }
    // Lower side windows on wider buildings
    if (fd >= 3.2) {
      const sideWinY = stories === 2 ? upperBaseY + upperH * 0.54 : winY;
      addMullionedWindow(group, fw * 0.5 + 0.01, sideWinY, 0, Math.PI * 0.5, winW * 0.9, winH * 0.92, winFrameMat, stoneMat, windowGlowMat, wallStyle === 'dressed_stone');
      addMullionedWindow(group, -fw * 0.5 - 0.01, sideWinY, 0, -Math.PI * 0.5, winW * 0.9, winH * 0.92, winFrameMat, stoneMat, windowGlowMat, wallStyle === 'dressed_stone');
    }
    // Ground floor flanking windows on 2-story buildings
    if (stories === 2 && lowerW >= 5.0) {
      const gWinY = wallStartY + lowerH * 0.56;
      for (const s of [-1, 1] as const) {
        const gwx = s * lowerW * 0.3;
        if (doorSide === 'front' && Math.abs(gwx - doorOffset) < 1.05) continue;
        addMullionedWindow(group, gwx, gWinY, lowerD * 0.5 + 0.01, 0, winW * 0.92, winH * 0.85, darkTimberMat, stoneMat, windowGlowMat, false);
      }
    }
  }

  // Sculpted overhanging roof
  const rHeight = roofHeight ?? Math.min(3.4, Math.max(1.55, Math.min(fw, fd) * 0.56));
  const roofBaseY = topWallY + 0.08;

  if (roofStyle === 'gable') {
    // Concave gable roof oriented so ridge runs along X (matching width)
    const roofGeo = createConcaveGableRoofGeo(fd, rHeight, fw, 0.42, 0.46);
    const roofMesh = markShadow(new THREE.Mesh(roofGeo, roofMat));
    roofMesh.rotation.y = Math.PI * 0.5;
    roofMesh.position.y = roofBaseY;
    group.add(roofMesh);

    // Gable end triangular infill panels
    const infillGeo = createGableInfillGeo(fd - 0.06, rHeight, 0.16);
    for (const s of [-1, 1] as const) {
      const inf = markShadow(new THREE.Mesh(infillGeo, bodyMat), true, true);
      inf.rotation.y = Math.PI * 0.5;
      inf.position.set(s * (fw * 0.5 - 0.08), roofBaseY, 0);
      group.add(inf);
    }

    // Carved ridge beam with protruding ends
    const ridge = markShadow(new THREE.Mesh(new THREE.BoxGeometry(fw + 1.1, 0.18, 0.2), darkTimberMat));
    ridge.position.y = roofBaseY + rHeight - 0.02;
    group.add(ridge);

    // Gable bargeboards framing front & rear slopes at each end
    const slopeLen = Math.hypot(fd * 0.5 + 0.42, rHeight + 0.1);
    const slopeAng = Math.atan2(rHeight + 0.1, fd * 0.5 + 0.42);
    const bargeGeo = new THREE.BoxGeometry(0.14, 0.18, slopeLen);
    for (const sx of [-1, 1] as const) {
      const bx = sx * (fw * 0.5 + 0.42);
      for (const sz of [-1, 1] as const) {
        const barge = markShadow(new THREE.Mesh(bargeGeo, darkTimberMat), false, true);
        barge.position.set(bx, roofBaseY + rHeight * 0.46, sz * (fd * 0.27 + 0.1));
        barge.rotation.x = sz * slopeAng;
        group.add(barge);
      }
    }
  } else {
    // 'hipped' or 'steep_spire'
    const actualH = roofStyle === 'steep_spire' ? rHeight * 1.28 : rHeight;
    const hipGeo = createHippedRoofGeo(fw, fd, actualH, 0.48, 0.48);
    const hipRoof = markShadow(new THREE.Mesh(hipGeo, roofMat));
    hipRoof.position.y = roofBaseY + 0.04;
    group.add(hipRoof);

    // Wooden ridge crest cap + end finials
    const ridgeLen = Math.max(0.4, Math.abs(fw - fd * 0.82));
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(fw >= fd ? ridgeLen + 0.24 : 0.22, 0.18, fw >= fd ? 0.22 : ridgeLen + 0.24),
      darkTimberMat
    );
    ridge.position.y = roofBaseY + actualH + 0.05;
    group.add(ridge);

    if (roofStyle === 'steep_spire') {
      const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), hardwareMat);
      fin.scale.set(0.7, 1.8, 0.7);
      fin.position.y = roofBaseY + actualH + 0.48;
      group.add(fin);
    }
  }

  // Stone chimney stack with corbelled cap
  if (hasChimney) {
    const chX = chimneySide * Math.max(0.6, fw * 0.3);
    const chZ = -fd * 0.24;
    const chH = rHeight + 1.45;
    const chBaseY = topWallY - 0.5;
    const chW = Math.min(0.92, Math.max(0.56, fw * 0.13));
    const stack = markShadow(new THREE.Mesh(new THREE.BoxGeometry(chW, chH, chW), darkStoneMat));
    stack.position.set(chX, chBaseY + chH * 0.5, chZ);
    const cap = markShadow(new THREE.Mesh(new THREE.BoxGeometry(chW + 0.24, 0.18, chW + 0.24), stoneMat));
    cap.position.set(chX, chBaseY + chH + 0.08, chZ);
    const flue = new THREE.Mesh(
      new THREE.BoxGeometry(chW * 0.62, 0.14, chW * 0.62),
      new THREE.MeshBasicMaterial({ color: '#141118' })
    );
    flue.position.set(chX, chBaseY + chH + 0.14, chZ);
    group.add(stack, cap, flue);
  }

  return group;
}

// ---------------------------------------------------------------------------
// 5. Sculpted Blacksmith Forge
// ---------------------------------------------------------------------------

export interface BlacksmithForgeOptions {
  scale?: number;
  width?: number;
  depth?: number;
  height?: number;
  facing?: '+z' | '-z' | '+x' | '-x';
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  woodMat?: THREE.Material;
  darkWoodMat?: THREE.Material;
  ironMat: THREE.Material;
  flameMat?: THREE.Material;
  hasBellows?: boolean;
  bellowsSide?: -1 | 1;
}

/**
 * Builds a sculpted arched stone blacksmith forge with stepped hearth plinth,
 * tapered masonry body & corner quoins, arched firebox framing glowing ember coals
 * & layered orange-gold flames, iron-banded stepped chimney stack, and articulated
 * wooden-and-leather bellows mounted on a side trestle.
 */
export function createBlacksmithForge(opts: BlacksmithForgeOptions): THREE.Group {
  const {
    scale = 1.0,
    width = 2.0,
    depth = 1.65,
    height = 2.2,
    facing = '+z',
    stoneMat,
    darkStoneMat,
    woodMat,
    darkWoodMat = woodMat,
    ironMat,
    flameMat,
    hasBellows = true,
    bellowsSide = 1
  } = opts;

  const group = new THREE.Group();
  group.name = 'blacksmithForge';
  group.userData.archType = 'blacksmith_forge';

  const inner = new THREE.Group();
  const s = scale;
  const w = width * s;
  const d = depth * s;
  const h = height * s;

  // Stepped hearth stone plinth
  const plinth = markShadow(new THREE.Mesh(new THREE.BoxGeometry(w * 1.14, 0.36 * s, d * 1.14), darkStoneMat));
  plinth.position.y = 0.18 * s;
  const plinthStep = markShadow(new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.24 * s, d * 1.06), stoneMat));
  plinthStep.position.y = 0.48 * s;
  inner.add(plinth, plinthStep);

  // Tapered masonry hearth body
  const bodyH = h * 0.72;
  const bodyStartY = 0.6 * s;
  const body = markShadow(
    new THREE.Mesh(
      createBatteredPlinthGeo(w, bodyH, d, d * 0.86),
      stoneMat
    )
  );
  body.position.y = bodyStartY;
  inner.add(body);

  // Protruding alternating dark stone corner quoins
  const quoinH = bodyH / 5;
  const quoinGeo = new THREE.BoxGeometry(0.22 * s, quoinH * 0.82, 0.24 * s);
  for (let i = 0; i < 4; i++) {
    const qy = bodyStartY + (i + 0.5) * quoinH;
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const q = markShadow(new THREE.Mesh(quoinGeo, darkStoneMat), false, true);
        q.position.set(sx * (w * 0.48), qy, sz * (d * 0.44));
        inner.add(q);
      }
    }
  }

  // Arched stone firebox opening protruding cleanly past the sloped hearth front face
  const openR = Math.min(w * 0.28, 0.56 * s);
  const archSpringY = bodyStartY + 0.34 * s;
  const frontSlopeT = Math.min(1, Math.max(0, (archSpringY - bodyStartY) / bodyH));
  const zFront = THREE.MathUtils.lerp(d * 0.5, d * 0.43, frontSlopeT);
  const archDepth = 0.36 * s;
  const archRing = markShadow(
    new THREE.Mesh(createVoussoirArchGeo(openR, openR + 0.22 * s, archDepth, 8, false), darkStoneMat)
  );
  archRing.position.set(0, archSpringY, zFront + archDepth * 0.36);
  inner.add(archRing);

  // Side stone piers framing lower half of firebox arch down to hearth sill
  const pierH = 0.34 * s;
  const pierGeo = new THREE.BoxGeometry(0.22 * s, pierH, archDepth);
  for (const sx of [-1, 1] as const) {
    const pier = markShadow(new THREE.Mesh(pierGeo, darkStoneMat), true, true);
    pier.position.set(sx * (openR + 0.11 * s), bodyStartY + pierH * 0.5, zFront + archDepth * 0.36);
    inner.add(pier);
  }

  // Projecting stone hearth sill ledge beneath firebox opening
  const hearthSill = markShadow(
    new THREE.Mesh(new THREE.BoxGeometry((openR + 0.3 * s) * 2, 0.14 * s, archDepth + 0.16 * s), darkStoneMat)
  );
  hearthSill.position.set(0, bodyStartY + 0.05 * s, zFront + archDepth * 0.38);
  inner.add(hearthSill);

  // Dark arched backing plate sitting cleanly IN FRONT of the sloped masonry body inside the arch opening
  const alcoveShape = new THREE.Shape();
  alcoveShape.moveTo(-openR * 1.02, -pierH + 0.02 * s);
  alcoveShape.lineTo(openR * 1.02, -pierH + 0.02 * s);
  alcoveShape.lineTo(openR * 1.02, 0);
  alcoveShape.absarc(0, 0, openR * 1.02, 0, Math.PI, false);
  alcoveShape.closePath();
  const alcoveMat = new THREE.MeshBasicMaterial({ color: '#180c08' });
  const alcove = new THREE.Mesh(new THREE.ShapeGeometry(alcoveShape, 8), alcoveMat);
  alcove.position.set(0, archSpringY, zFront + 0.025 * s);
  inner.add(alcove);

  // Glowing ember coals bed + layered flame tongues framed clearly inside the firebox arch
  const emberBedMat = flameMat ?? new THREE.MeshStandardMaterial({
    color: '#ff9e3d',
    emissive: '#ff5210',
    emissiveIntensity: 2.35,
    roughness: 0.38
  });
  const hotCoreMat = new THREE.MeshBasicMaterial({ color: '#fff0a6' });
  const coals = new THREE.Mesh(new THREE.DodecahedronGeometry(openR * 0.56, 0), emberBedMat);
  coals.scale.set(1.42, 0.36, 0.62);
  coals.position.set(0, bodyStartY + 0.16 * s, zFront + 0.16 * s);
  inner.add(coals);

  const flameGrp = new THREE.Group();
  flameGrp.userData.isForgeFlame = true;
  flameGrp.position.set(0, bodyStartY + 0.18 * s, zFront + 0.17 * s);
  for (const [fx, fh, fr] of [
    [-0.18 * s, 0.44 * s, 0.15 * s],
    [0, 0.62 * s, 0.2 * s],
    [0.18 * s, 0.4 * s, 0.14 * s]
  ]) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(fr, fh, 5), emberBedMat);
    outer.position.set(fx, fh * 0.46, 0);
    flameGrp.add(outer);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15 * s, 0), hotCoreMat);
  core.scale.set(1.05, 1.45, 0.72);
  core.position.set(0, 0.22 * s, 0.06 * s);
  flameGrp.add(core);
  inner.add(flameGrp);

  // Iron front reinforcement strap band across masonry body
  const strap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08 * s, 0.1 * s, d * 0.94), ironMat);
  strap.position.y = bodyStartY + bodyH - 0.18 * s;
  inner.add(strap);

  // Flared stone smoke hood -> stepped corbelled chimney stack + iron bands + rain cap
  const hoodY = bodyStartY + bodyH;
  const hoodH = 0.72 * s;
  const hood = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(w * 0.28, w * 0.56, hoodH, 4), darkStoneMat)
  );
  hood.rotation.y = Math.PI * 0.25;
  hood.position.y = hoodY + hoodH * 0.5;
  inner.add(hood);

  const stackW = w * 0.44;
  const stackH = h * 0.76;
  const stackY = hoodY + hoodH;
  const stack = markShadow(new THREE.Mesh(new THREE.BoxGeometry(stackW, stackH, stackW), stoneMat));
  stack.position.y = stackY + stackH * 0.5;
  inner.add(stack);

  for (const frac of [0.32, 0.72]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.09 * s, 0.09 * s, stackW + 0.09 * s), ironMat);
    band.position.y = stackY + stackH * frac;
    inner.add(band);
  }

  // Corbelled chimney crown & rain cap
  const crown = markShadow(new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.22 * s, 0.18 * s, stackW + 0.22 * s), darkStoneMat));
  crown.position.y = stackY + stackH + 0.08 * s;
  const capSlab = markShadow(new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.34 * s, 0.12 * s, stackW + 0.34 * s), darkStoneMat));
  capSlab.position.y = stackY + stackH + 0.42 * s;
  inner.add(crown, capSlab);
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.24 * s, 0.08 * s), ironMat);
      p.position.set(sx * stackW * 0.42, stackY + stackH + 0.28 * s, sz * stackW * 0.42);
      inner.add(p);
    }
  }

  // Articulated wooden-and-leather bellows beside hearth
  if (hasBellows) {
    const bWoodMat = woodMat ?? makeTwilightMat('#69462a', { roughness: 0.84 });
    const bFrameMat = darkWoodMat ?? bWoodMat;
    const leatherMat = makeTwilightMat('#4b2e21', { roughness: 0.92 });
    const bGrp = new THREE.Group();
    bGrp.name = 'forgeBellows';
    const bx = bellowsSide * (w * 0.66);
    bGrp.position.set(bx, 0, 0.05 * s);

    // Trestle stand legs
    for (const lz of [-0.26 * s, 0.26 * s]) {
      const leg = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.86 * s, 0.1 * s), bFrameMat), false, true);
      leg.position.set(bellowsSide * 0.18 * s, 0.43 * s, lz);
      bGrp.add(leg);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.1 * s, 0.64 * s), bFrameMat);
    bar.position.set(bellowsSide * 0.18 * s, 0.86 * s, 0);
    bGrp.add(bar);

    // Lower & angled upper wooden paddle boards
    const paddleGeo = new THREE.BoxGeometry(0.68 * s, 0.06 * s, 0.46 * s);
    const botBoard = markShadow(new THREE.Mesh(paddleGeo, bWoodMat), false, true);
    botBoard.position.set(bellowsSide * 0.12 * s, 0.88 * s, 0);
    const topBoard = markShadow(new THREE.Mesh(paddleGeo, bWoodMat), false, true);
    topBoard.position.set(bellowsSide * 0.12 * s, 1.12 * s, 0);
    topBoard.rotation.z = bellowsSide * 0.26;
    bGrp.add(botBoard, topBoard);

    // Pleated leather accordion bag between paddles
    const bag = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.24 * s, 0.22 * s, 8), leatherMat), false, true);
    bag.position.set(bellowsSide * 0.15 * s, 1.0 * s, 0);
    bGrp.add(bag);

    // Iron nozzle pipe running into forge firebox side
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.085 * s, 0.48 * s, 7), ironMat);
    nozzle.rotation.z = Math.PI * 0.5;
    nozzle.position.set(-bellowsSide * 0.24 * s, 0.92 * s, 0);
    bGrp.add(nozzle);

    inner.add(bGrp);
  }

  // Apply facing rotation
  if (facing === '-z') inner.rotation.y = Math.PI;
  else if (facing === '+x') inner.rotation.y = Math.PI * 0.5;
  else if (facing === '-x') inner.rotation.y = -Math.PI * 0.5;

  group.add(inner);
  return group;
}

// ---------------------------------------------------------------------------
// 6. Sculpted Medieval Market Stall
// ---------------------------------------------------------------------------

export interface MarketStallOptions {
  width?: number;
  depth?: number;
  height?: number;
  canopyMat?: THREE.Material;
  canopyColor?: string;
  stripeMat?: THREE.Material;
  stripeColor?: string;
  woodMat: THREE.Material;
  darkWoodMat?: THREE.Material;
  ironMat?: THREE.Material;
  glowMat?: THREE.Material;
  hasDisplayCrates?: boolean;
  hasSideDrape?: boolean;
  hasLanternHook?: boolean;
  displayKind?: MarketStallDisplayKind;
}

export type MarketStallDisplayKind =
  | 'armory'
  | 'provisions'
  | 'apothecary'
  | 'ranged'
  | 'magic'
  | 'fishmonger'
  | 'general'
  | 'produce'
  | 'artisan';

function buildStallDisplayItems(
  kind: MarketStallDisplayKind,
  cW: number,
  cH: number,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  ironMat?: THREE.Material,
  glowMat?: THREE.Material
): THREE.Group {
  const display = new THREE.Group();
  display.name = 'stallDisplayItems';
  display.userData.displayKind = kind;

  const steelMat = ironMat ?? makeTwilightMat('#6e7580', { roughness: 0.35, metalness: 0.8 });
  const leatherMat = makeTwilightMat('#5c3a21', { roughness: 0.82 });
  const goldMat = makeTwilightMat('#c9a24b', { roughness: 0.32, metalness: 0.78 });
  const clothMat = makeTwilightMat('#b8a586', { roughness: 0.9 });
  const sackMat = makeTwilightMat('#8f754f', { roughness: 0.92 });
  const brightSteel = makeTwilightMat('#aeb6c2', { roughness: 0.28, metalness: 0.85 });

  const makeTray = (tx: number, tz = -0.02, tilt = 0.14): THREE.Group => {
    const tray = new THREE.Group();
    tray.position.set(tx, cH + 0.06, tz);
    tray.rotation.x = tilt;
    const box = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.44), woodMat), false, true);
    tray.add(box);
    display.add(tray);
    return tray;
  };

  const addSack = (sx: number, sz: number, scale = 1.0): void => {
    const sack = markShadow(new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 9, 8), sackMat), false, true);
    sack.scale.set(1.0, 1.18, 0.92);
    sack.position.set(sx, cH + 0.13 * scale, sz);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.075 * scale, 0.09 * scale, 7), sackMat);
    neck.position.set(sx, cH + 0.26 * scale, sz);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.052 * scale, 0.012 * scale, 5, 10), leatherMat);
    tie.rotation.x = Math.PI * 0.5;
    tie.position.set(sx, cH + 0.23 * scale, sz);
    display.add(sack, neck, tie);
  };

  const addBrassLantern = (lx: number, lz: number): void => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.05, 8), goldMat);
    base.position.set(lx, cH + 0.025, lz);
    const glassMat =
      glowMat ??
      makeTwilightMat('#ffe1a3', {
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
        roughness: 0.2,
        transparent: true,
        opacity: 0.9
      });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.14, 8), glassMat);
    glass.position.set(lx, cH + 0.12, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.08, 8), goldMat);
    cap.position.set(lx, cH + 0.23, lz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 5, 10), goldMat);
    ring.position.set(lx, cH + 0.28, lz);
    display.add(base, glass, cap, ring);
  };

  const addRopeCoil = (rx: number, rz: number): void => {
    const ropeMat = makeTwilightMat('#9a7b4f', { roughness: 0.95 });
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11 - i * 0.015, 0.024, 6, 12), ropeMat);
      coil.rotation.x = Math.PI * 0.5;
      coil.position.set(rx, cH + 0.024 + i * 0.036, rz);
      display.add(coil);
    }
  };

  const addProduceAssortment = (includeFullProduce: boolean): void => {
    const breadMat = makeTwilightMat('#b87433', { roughness: 0.85 });
    const cheeseMat = makeTwilightMat('#d9a441', { roughness: 0.72 });
    const appleMat = makeTwilightMat('#9e2a2b', { roughness: 0.5 });
    const cabbageMat = makeTwilightMat('#4d6b3c', { roughness: 0.78 });
    const carrotMat = makeTwilightMat('#c96a21', { roughness: 0.76 });

    // Left tray: warm bread loaves & cheese wheel
    const trayL = makeTray(-cW * 0.29, 0.0);
    const loaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 9, 7), breadMat);
    loaf1.scale.set(1.35, 0.68, 0.82);
    loaf1.position.set(-0.11, 0.09, -0.05);
    const loaf2 = loaf1.clone();
    loaf2.position.set(0.11, 0.09, 0.07);
    loaf2.rotation.y = 0.35;
    trayL.add(loaf1, loaf2);

    // Center: cheese wheel + cut wedge
    const cheese = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.11, 14, 1, false, 0.5, Math.PI * 1.75), cheeseMat), false, true);
    cheese.position.set(-0.02, cH + 0.055, 0.06);
    const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 6, 1, false, 0, 0.65), cheeseMat);
    wedge.position.set(0.12, cH + 0.045, 0.15);
    display.add(cheese, wedge);

    // Right tray: apples, cabbages, carrots
    const trayR = makeTray(cW * 0.24, -0.02);
    for (const [ax, az] of [[-0.16, -0.08], [-0.04, -0.11], [-0.11, 0.04]]) {
      const apple = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 7), appleMat);
      apple.position.set(ax, 0.1, az);
      trayR.add(apple);
    }
    const cab = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), cabbageMat);
    cab.position.set(0.12, 0.11, -0.06);
    trayR.add(cab);
    for (let i = 0; i < (includeFullProduce ? 3 : 2); i++) {
      const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.17, 6), carrotMat);
      carrot.rotation.x = Math.PI * 0.5;
      carrot.rotation.z = -0.35 + i * 0.25;
      carrot.position.set(0.04 + i * 0.065, 0.08, 0.1);
      trayR.add(carrot);
    }

    // Tied grain/meat sack on corner
    addSack(cW * 0.37, 0.12, 0.85);
  };

  switch (kind) {
    case 'armory': {
      // Laid & upright miniature swords
      const makeSword = (scale = 1.0): THREE.Group => {
        const s = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.048 * scale, 0.58 * scale, 0.016 * scale), brightSteel);
        blade.position.y = 0.38 * scale;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032 * scale, 0.11 * scale, 4), brightSteel);
        tip.rotation.y = Math.PI * 0.25;
        tip.position.y = 0.72 * scale;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.19 * scale, 0.032 * scale, 0.042 * scale), goldMat);
        guard.position.y = 0.09 * scale;
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.024 * scale, 0.14 * scale, 7), leatherMat);
        grip.position.y = 0.01 * scale;
        const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032 * scale, 7, 6), goldMat);
        pommel.position.y = -0.07 * scale;
        s.add(blade, tip, guard, grip, pommel);
        return s;
      };
      // Laid sword across left side of counter
      const laidSword = makeSword(0.92);
      laidSword.rotation.z = Math.PI * 0.5;
      laidSword.rotation.y = 0.22;
      laidSword.position.set(-cW * 0.14, cH + 0.032, 0.1);
      display.add(laidSword);

      // Upright sword on wooden stand block
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), darkWoodMat);
      stand.position.set(-cW * 0.34, cH + 0.04, -0.08);
      const uprightSword = makeSword(0.85);
      uprightSword.position.set(-cW * 0.34, cH + 0.12, -0.08);
      uprightSword.rotation.z = -0.08;
      display.add(stand, uprightSword);

      // Painted heraldic shield leaning against back edge
      const shield = new THREE.Group();
      shield.position.set(0.02, cH + 0.28, -0.14);
      shield.rotation.x = -0.28;
      const shFace = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.045, 6), steelMat), false, true);
      shFace.rotation.x = Math.PI * 0.5;
      const shPaint = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.052, 6), makeTwilightMat('#7c2424', { roughness: 0.65 }));
      shPaint.rotation.x = Math.PI * 0.5;
      const shCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.06), goldMat);
      const shCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.06), goldMat);
      shield.add(shFace, shPaint, shCrossV, shCrossH);
      display.add(shield);

      // Steel/iron helmet on wooden stand
      const hStand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.085, 0.22, 8), darkWoodMat);
      hStand.position.set(cW * 0.32, cH + 0.11, -0.02);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), brightSteel);
      dome.position.set(cW * 0.32, cH + 0.27, -0.02);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 5, 12), steelMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(cW * 0.32, cH + 0.23, -0.02);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.24), makeTwilightMat('#8b2b2b', { roughness: 0.78 }));
      crest.position.set(cW * 0.32, cH + 0.39, -0.02);
      display.add(hStand, dome, rim, crest);
      break;
    }

    case 'provisions':
      addProduceAssortment(false);
      break;

    case 'produce':
      addProduceAssortment(true);
      break;

    case 'fishmonger': {
      // Wooden fish tray with 3 silvery trout/salmon
      const tray = makeTray(-cW * 0.1, 0.0, 0.16);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.52), woodMat);
      board.position.set(0, 0.04, 0);
      tray.add(board);
      const fishMats = [
        makeTwilightMat('#9fb2bf', { roughness: 0.3, metalness: 0.45 }),
        makeTwilightMat('#b08d85', { roughness: 0.32, metalness: 0.38 }),
        makeTwilightMat('#8fa8b5', { roughness: 0.28, metalness: 0.48 })
      ];
      for (let i = 0; i < 3; i++) {
        const fish = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 7), fishMats[i]);
        body.scale.set(2.35, 0.45, 0.78);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 4), fishMats[i]);
        tail.rotation.z = Math.PI * 0.5;
        tail.scale.set(1.0, 0.35, 1.0);
        tail.position.set(-0.22, 0, 0);
        fish.add(body, tail);
        fish.position.set(-0.08 + i * 0.06, 0.1, -0.14 + i * 0.14);
        fish.rotation.y = (i - 1) * 0.18;
        tray.add(fish);
      }

      // Small ice/salt wooden bucket with pale ice chips
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 10), darkWoodMat);
      bucket.position.set(cW * 0.31, cH + 0.12, 0.02);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 5, 12), steelMat);
      hoop.rotation.x = Math.PI * 0.5;
      hoop.position.set(cW * 0.31, cH + 0.19, 0.02);
      const iceMat = makeTwilightMat('#cfe6f2', { roughness: 0.22, metalness: 0.12 });
      display.add(bucket, hoop);
      for (const [ix, iz, iy] of [[-0.04, -0.02, 0.24], [0.05, 0.03, 0.25], [0.0, 0.05, 0.23]]) {
        const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.048, 0), iceMat);
        chip.position.set(cW * 0.31 + ix, cH + iy, 0.02 + iz);
        display.add(chip);
      }
      break;
    }

    case 'apothecary': {
      // Glowing emerald, amber, crimson, sapphire glass potion vials
      const potionColors = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6'];
      const corkMat = makeTwilightMat('#8a6842', { roughness: 0.9 });
      for (let i = 0; i < potionColors.length; i++) {
        const vx = -cW * 0.32 + i * 0.28;
        const vz = i % 2 === 0 ? -0.04 : 0.1;
        const pMat = makeTwilightMat(potionColors[i], {
          emissive: potionColors[i],
          emissiveIntensity: 0.85,
          roughness: 0.16,
          metalness: 0.12,
          transparent: true,
          opacity: 0.88
        });
        const flask = new THREE.Mesh(new THREE.SphereGeometry(0.078, 9, 8), pMat);
        flask.scale.set(1.0, 1.12, 1.0);
        flask.position.set(vx, cH + 0.085, vz);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.09, 7), makeTwilightMat('#d8e8f0', { roughness: 0.15, transparent: true, opacity: 0.65 }));
        neck.position.set(vx, cH + 0.175, vz);
        const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.04, 6), corkMat);
        cork.position.set(vx, cH + 0.225, vz);
        display.add(flask, neck, cork);
      }

      // Carved stone mortar-and-pestle
      const mortarMat = makeTwilightMat('#7b7670', { roughness: 0.88 });
      const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.095, 0.14, 10), mortarMat);
      mortar.position.set(cW * 0.28, cH + 0.07, 0.02);
      const pestle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.22, 7), mortarMat);
      pestle.position.set(cW * 0.31, cH + 0.16, 0.04);
      pestle.rotation.z = -0.52;
      display.add(mortar, pestle);
      break;
    }

    case 'ranged': {
      // Leaning curved shortbow
      const bow = new THREE.Group();
      bow.position.set(-cW * 0.22, cH + 0.34, -0.08);
      bow.rotation.z = -0.26;
      bow.rotation.x = -0.18;
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.34, -0.08),
        new THREE.Vector3(0, -0.16, 0.08),
        new THREE.Vector3(0, 0.0, 0.11),
        new THREE.Vector3(0, 0.16, 0.08),
        new THREE.Vector3(0, 0.34, -0.08)
      ]);
      const stave = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 12, 0.022, 6, false), darkWoodMat);
      const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.68, 5), clothMat);
      bowString.position.set(0, 0, -0.08);
      bow.add(stave, bowString);
      display.add(bow);

      // Wooden quiver stocked with fletched arrows
      const qx = cW * 0.06;
      const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.32, 8), leatherMat);
      quiver.position.set(qx, cH + 0.16, -0.02);
      display.add(quiver);
      const fletchMat = makeTwilightMat('#d6d3d1', { roughness: 0.78 });
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.3;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.36, 5), woodMat);
        shaft.position.set(qx + Math.cos(ang) * 0.032, cH + 0.28, -0.02 + Math.sin(ang) * 0.032);
        shaft.rotation.z = Math.cos(ang) * 0.12;
        const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 4), fletchMat);
        fletch.position.set(qx + Math.cos(ang) * 0.044, cH + 0.45, -0.02 + Math.sin(ang) * 0.032);
        display.add(shaft, fletch);
      }

      // Bundled arrowheads on right side
      const ahTray = makeTray(cW * 0.3, 0.05, 0.08);
      for (const [hx, hz] of [[-0.09, -0.04], [0.02, 0.03], [0.11, -0.05]]) {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), brightSteel);
        tip.rotation.x = Math.PI * 0.5;
        tip.position.set(hx, 0.09, hz);
        ahTray.add(tip);
      }
      break;
    }

    case 'magic': {
      // Crystal-tipped miniature staff laid/angled on counter
      const staff = new THREE.Group();
      staff.position.set(-cW * 0.26, cH + 0.32, -0.06);
      staff.rotation.z = -0.35;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.68, 7), darkWoodMat);
      const crystalMat = makeTwilightMat('#38bdf8', {
        emissive: '#0ea5e9',
        emissiveIntensity: 1.35,
        roughness: 0.14,
        metalness: 0.25
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.082, 0), crystalMat);
      orb.position.y = 0.4;
      staff.add(rod, orb);
      display.add(staff);

      // Stacked arcane rune stones glowing softly
      const runeMat = makeTwilightMat('#93a3b8', { roughness: 0.65 });
      const runeGlow = makeTwilightMat('#a78bfa', {
        emissive: '#7c3aed',
        emissiveIntensity: 1.0,
        roughness: 0.25
      });
      for (let i = 0; i < 3; i++) {
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.075 - i * 0.01, 0.085 - i * 0.01, 0.042, 6), i === 2 ? runeGlow : runeMat);
        stone.position.set(0.02, cH + 0.021 + i * 0.043, 0.06);
        display.add(stone);
      }

      // Leather-bound spellbook with gold clasp
      const book = new THREE.Group();
      book.position.set(cW * 0.28, cH + 0.055, 0.0);
      book.rotation.y = -0.32;
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.34), makeTwilightMat('#4a2c5a', { roughness: 0.78 }));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.31), clothMat);
      pages.position.x = 0.015;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.07), goldMat);
      clasp.position.set(0.14, 0, 0);
      book.add(cover, pages, clasp);
      display.add(book);
      break;
    }

    case 'artisan': {
      addBrassLantern(-cW * 0.34, 0.04);
      // Stacked crafted ingots (copper, bronze, iron)
      const ingotMats = [
        makeTwilightMat('#b45309', { roughness: 0.34, metalness: 0.8 }),
        makeTwilightMat('#a8874a', { roughness: 0.3, metalness: 0.84 }),
        brightSteel
      ];
      for (let i = 0; i < 3; i++) {
        const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.06, 0.095), ingotMats[i]);
        ingot.position.set(-0.02 + (i % 2) * 0.08, cH + 0.03 + Math.floor(i / 2) * 0.062, -0.02);
        display.add(ingot);
      }
      // Rolled cloth bolt
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.36, 10), makeTwilightMat('#6e3232', { roughness: 0.9 }));
      bolt.rotation.z = Math.PI * 0.5;
      bolt.position.set(0.05, cH + 0.068, 0.16);
      display.add(bolt);
      // Coil of rope + artisan hammer
      addRopeCoil(cW * 0.3, -0.04);
      const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 6), darkWoodMat);
      hHandle.rotation.z = Math.PI * 0.5;
      hHandle.position.set(cW * 0.24, cH + 0.03, 0.15);
      const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.12), steelMat);
      hHead.position.set(cW * 0.36, cH + 0.04, 0.15);
      display.add(hHandle, hHead);
      break;
    }

    case 'general':
    default: {
      addBrassLantern(-cW * 0.33, 0.02);
      // Rolled parchment / cloth bolts
      const bolt1 = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.34, 10), clothMat);
      bolt1.rotation.z = Math.PI * 0.5;
      bolt1.position.set(-0.02, cH + 0.062, -0.05);
      const bolt2 = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.32, 10), makeTwilightMat('#3a546b', { roughness: 0.9 }));
      bolt2.rotation.z = Math.PI * 0.5;
      bolt2.position.set(0.0, cH + 0.058, 0.1);
      display.add(bolt1, bolt2);
      // Coil of rope + tied supply sack
      addRopeCoil(cW * 0.24, 0.06);
      addSack(cW * 0.36, -0.08, 0.72);
      break;
    }
  }

  return display;
}

/**
 * Builds a sculpted medieval market stall with 4 turned wooden corner posts,
 * diagonal eaves brace struts, curved/arched striped fabric canopy roof,
 * scalloped hanging valances, framed plank counter with overhanging sill,
 * and angled wooden display crates/goods trays on the counter.
 */
export function createMarketStall(opts: MarketStallOptions): THREE.Group {
  const {
    width = 2.6,
    depth = 1.4,
    height = 2.35,
    canopyMat,
    canopyColor = '#782a2a',
    stripeMat,
    stripeColor = '#cfc0a4',
    woodMat,
    darkWoodMat = woodMat,
    ironMat,
    glowMat,
    hasDisplayCrates = true,
    hasSideDrape = true,
    hasLanternHook = false,
    displayKind = 'general'
  } = opts;

  const group = new THREE.Group();
  group.name = 'marketStall';
  group.userData.archType = 'market_stall';
  group.userData.displayKind = displayKind;

  const primaryCloth = canopyMat ?? makeTwilightMat(canopyColor, { roughness: 0.9, side: THREE.DoubleSide });
  const secondaryCloth = stripeMat ?? makeTwilightMat(stripeColor, { roughness: 0.9, side: THREE.DoubleSide });

  const postX = width * 0.45;
  const postZ = depth * 0.38;
  const postGeo = createTurnedPostGeo(height, 0.068);
  const braceGeo = new THREE.BoxGeometry(0.065, 0.56, 0.065);

  // 4 turned wooden corner posts + diagonal eaves brace struts
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const post = markShadow(new THREE.Mesh(postGeo, darkWoodMat));
      post.position.set(sx * postX, 0, sz * postZ);
      group.add(post);

      // Diagonal brace strut to side eaves rail
      const brace = markShadow(new THREE.Mesh(braceGeo, darkWoodMat), false, true);
      brace.position.set(sx * (postX - 0.14), height - 0.34, sz * postZ);
      brace.rotation.z = sx * -0.78;
      group.add(brace);
    }
  }

  // Timber eaves rails & center ridge pole
  const railGeo = new THREE.BoxGeometry(width + 0.18, 0.08, 0.08);
  for (const sz of [-1, 1] as const) {
    const rail = markShadow(new THREE.Mesh(railGeo, darkWoodMat), false, true);
    rail.position.set(0, height - 0.06, sz * postZ);
    group.add(rail);
  }
  const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, width + 0.24, 6), darkWoodMat);
  ridgePole.rotation.z = Math.PI * 0.5;
  ridgePole.position.set(0, height + 0.22, 0);
  group.add(ridgePole);

  // Curved/arched striped fabric canopy roof
  const canopyW = width + 0.34;
  const canopyD = depth + 0.52;
  const stripeCount = 5;
  const stripW = canopyW / stripeCount;
  const stripGeo = createCurvedCanopyGeo(stripW + 0.008, canopyD, 0.3, 0.06);
  for (let i = 0; i < stripeCount; i++) {
    const sx = -canopyW * 0.5 + (i + 0.5) * stripW;
    const mat = i % 2 === 0 ? primaryCloth : secondaryCloth;
    const strip = markShadow(new THREE.Mesh(stripGeo, mat), true, true);
    strip.position.set(sx, height, 0);
    group.add(strip);
  }

  // Hanging scalloped trim valances along front and back eaves
  const valanceGeo = createScallopedValanceGeo(canopyW, 0.22, 7, 0.03);
  for (const sz of [-1, 1] as const) {
    const val = markShadow(new THREE.Mesh(valanceGeo, primaryCloth), false, true);
    val.position.set(0, height - 0.05, sz * (canopyD * 0.5 - 0.02));
    group.add(val);
  }

  // Framed plank counter with overhanging sill & apron panel
  const cW = width * 0.92;
  const cD = depth * 0.68;
  const cH = 0.92;
  const counterBox = markShadow(new THREE.Mesh(new THREE.BoxGeometry(cW, cH - 0.1, cD), woodMat));
  counterBox.position.y = (cH - 0.1) * 0.5;
  const counterTop = markShadow(new THREE.Mesh(new THREE.BoxGeometry(cW + 0.16, 0.1, cD + 0.18), darkWoodMat));
  counterTop.position.y = cH - 0.05;
  const counterBase = markShadow(new THREE.Mesh(new THREE.BoxGeometry(cW + 0.1, 0.14, cD + 0.08), darkWoodMat));
  counterBase.position.y = 0.07;
  // Recessed front apron panel framing
  const apron = new THREE.Mesh(new THREE.BoxGeometry(cW * 0.86, 0.48, 0.06), darkWoodMat);
  apron.position.set(0, 0.46, cD * 0.5 + 0.01);
  group.add(counterBox, counterTop, counterBase, apron);

  // Sculpted 3D counter display items matched to stall displayKind
  if (hasDisplayCrates || opts.displayKind) {
    group.add(buildStallDisplayItems(displayKind, cW, cH, woodMat, darkWoodMat, ironMat, glowMat));
  }

  // Optional side hanging cloth drape
  if (hasSideDrape) {
    const drape = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, depth * 0.68), secondaryCloth), false, true);
    drape.position.set(-postX, height - 0.56, 0);
    group.add(drape);
  }

  // Optional hanging iron lantern hook on front right post
  if (hasLanternHook && ironMat) {
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.045), ironMat);
    hook.position.set(postX + 0.14, height - 0.34, postZ + 0.06);
    group.add(hook);
    if (glowMat) {
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), glowMat);
      bulb.position.set(postX + 0.25, height - 0.48, postZ + 0.06);
      group.add(bulb);
    }
  }

  return group;
}

// ---------------------------------------------------------------------------
// 7. Offshore Harbor Breakwater Island Lighthouse
// ---------------------------------------------------------------------------

export interface HarborBreakwaterLighthouseOptions {
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  plasterMat: THREE.Material;
  roofMat: THREE.Material;
  ironMat: THREE.Material;
  timberMat?: THREE.Material;
  lanternGlowMat: THREE.Material;
}

export interface HarborBreakwaterLighthouseResult {
  group: THREE.Group;
  beaconPivot: THREE.Group;
  beamMaterials: THREE.ShaderMaterial[];
  lanternY: number;
  colliderRadius: number;
}

function markOwnedMat<T extends THREE.Material>(mat: T): T {
  mat.userData = { ...(mat.userData ?? {}), ownedByTerrainProp: true };
  return mat;
}

function createLighthouseSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createDisplacedRockGeo(
  baseGeo: THREE.BufferGeometry,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  seed: number,
  opts: {
    flattenTopY?: number;
    flattenBottomY?: number;
    ridgeAmp?: number;
    noiseAmp?: number;
  } = {}
): THREE.BufferGeometry {
  const geo = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
  baseGeo.dispose();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ridgeAmp = opts.ridgeAmp ?? 0.14;
  const noiseAmp = opts.noiseAmp ?? 0.12;
  const p1 = seed * 0.71;
  const p2 = seed * 1.37;
  const p3 = seed * 2.13;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const horiz = Math.hypot(x, z);

    const ridge = 1.0 - Math.abs(Math.sin(angle * 5.0 + y * 2.2 + p1));
    const strata = Math.sin(angle * 3.0 + p2) * 0.5 + Math.cos(angle * 7.0 - y * 3.1 + p3) * 0.5;
    const radialScale = 1.0 + (ridge - 0.5) * ridgeAmp + strata * noiseAmp;

    if (horiz > 1e-5) {
      x *= radialScale * scaleX;
      z *= radialScale * scaleZ;
    } else {
      x *= scaleX;
      z *= scaleZ;
    }

    y = y * scaleY + Math.sin(angle * 4.0 + p2) * noiseAmp * scaleY * 0.35;
    if (opts.flattenTopY !== undefined && y > opts.flattenTopY) {
      y = opts.flattenTopY + (y - opts.flattenTopY) * 0.08;
    }
    if (opts.flattenBottomY !== undefined && y < opts.flattenBottomY) {
      y = opts.flattenBottomY;
    }

    pos.setXYZ(
      i,
      Number.isFinite(x) ? x : 0,
      Number.isFinite(y) ? y : 0,
      Number.isFinite(z) ? z : 0
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createVolumetricBeamMaterial(opts: {
  opacity: number;
  nearColor: string;
  farColor: string;
  edgePower?: number;
  falloffPower?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opts.opacity },
      uNearColor: { value: new THREE.Color(opts.nearColor) },
      uFarColor: { value: new THREE.Color(opts.farColor) },
      uEdgePower: { value: opts.edgePower ?? 1.65 },
      uFalloffPower: { value: opts.falloffPower ?? 1.45 }
    },
    vertexShader: `
      varying float vT;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        // CylinderGeometry has uv.y = 1.0 at the narrow lantern end and uv.y = 0.0 at the wide far end.
        vT = clamp(1.0 - uv.y, 0.0, 1.0);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalMatrix * normal;
        vViewDir = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uNearColor;
      uniform vec3 uFarColor;
      uniform float uEdgePower;
      uniform float uFalloffPower;

      varying float vT;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        float nLen = length(vViewNormal);
        float vLen = length(vViewDir);
        vec3 n = nLen > 1e-5 ? vViewNormal / nLen : vec3(0.0, 0.0, 1.0);
        vec3 v = vLen > 1e-5 ? vViewDir / vLen : vec3(0.0, 0.0, 1.0);

        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float edgeSoft = pow(max(ndotv, 1e-5), uEdgePower);

        float t = clamp(vT, 0.0, 1.0);
        float distFade = smoothstep(0.0, 0.06, t) * pow(max(1.0 - t, 1e-5), uFalloffPower);

        float shimmer = 0.94 + 0.06 * sin(uTime * 1.4 - t * 6.0);
        vec3 color = mix(uNearColor, uFarColor, pow(max(t, 1e-5), 0.72));

        float alpha = clamp(edgeSoft * distFade * shimmer * uOpacity, 0.0, 1.0);
        vec3 finalColor = clamp(color, vec3(0.0), vec3(1.0));
        gl_FragColor = vec4(finalColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false
  });
  return markOwnedMat(mat);
}

/**
 * Builds the offshore Dawnport breakwater island lighthouse with a sculpted rocky
 * breakwater, tidal rock collar, sea-foam wash ring, landing steps, mooring posts,
 * castle-tower masonry bastion plinth, crimson-banded tapered shaft, wrought-iron
 * lantern gallery, flared crimson-copper cupola spire, and rotating dual volumetric
 * Fresnel light beams. Local y = 0 sits at the harbor water surface (OCEAN_WATER_Y).
 */
export function createHarborBreakwaterLighthouse(
  opts: HarborBreakwaterLighthouseOptions
): HarborBreakwaterLighthouseResult {
  const {
    stoneMat,
    darkStoneMat,
    plasterMat,
    ironMat,
    lanternGlowMat
  } = opts;

  const group = new THREE.Group();
  group.name = 'harborBreakwaterLighthouse';
  group.userData.archType = 'harbor_breakwater_lighthouse';

  const lanternY = 17.0;
  const colliderRadius = 5.6;
  const rng = createLighthouseSeededRng(42073);

  // Owned local materials (caller-supplied opts.*Mat are never marked owned)
  const bedrockMat = markOwnedMat(
    makeTwilightMat('#5a5661', { roughness: 0.92, metalness: 0.04, rimStrength: 0.34, shadowStrength: 0.42 })
  );
  const wetRockMat = markOwnedMat(
    new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.28, metalness: 0.14 })
  );
  applyTwilightShader(wetRockMat, { rimStrength: 0.56, shadowStrength: 0.46, celSpecular: 0.44 });

  const localTimberMat = opts.timberMat
    ? opts.timberMat
    : markOwnedMat(makeTwilightMat('#5d4633', { roughness: 0.9, rimStrength: 0.28, shadowStrength: 0.4 }));
  const ropeMat = markOwnedMat(makeTwilightMat('#9e8560', { roughness: 0.94, rimStrength: 0.22, shadowStrength: 0.3 }));
  const crimsonBandMat = markOwnedMat(
    new THREE.MeshStandardMaterial({ color: '#842e2e', roughness: 0.86, metalness: 0.04 })
  );
  applyTwilightShader(crimsonBandMat, { rimStrength: 0.38, shadowStrength: 0.36, celSpecular: 0.08 });
  const copperRoofMat = markOwnedMat(
    new THREE.MeshStandardMaterial({ color: '#8a3a30', roughness: 0.5, metalness: 0.32 })
  );
  applyTwilightShader(copperRoofMat, { rimStrength: 0.48, shadowStrength: 0.36, celSpecular: 0.32 });
  const brassMat = markOwnedMat(
    new THREE.MeshStandardMaterial({ color: '#c59a45', roughness: 0.32, metalness: 0.82 })
  );
  applyTwilightShader(brassMat, { rimStrength: 0.5, shadowStrength: 0.3, celSpecular: 0.45 });
  const outerGlassMat = markOwnedMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe8a8',
      emissive: '#ffbc47',
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const fresnelDrumMat = markOwnedMat(
    new THREE.MeshStandardMaterial({
      color: '#fff1bc',
      emissive: '#ffc454',
      emissiveIntensity: 2.4,
      roughness: 0.12,
      metalness: 0.12,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const beaconCoreMat = markOwnedMat(new THREE.MeshBasicMaterial({ color: '#fff8d6' }));

  const foamMat = markOwnedMat(
    new THREE.ShaderMaterial({
      vertexShader: `
        varying vec2 vPosXZ;
        void main() {
          vPosXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vPosXZ;
        void main() {
          float r = length(vPosXZ);
          float a = atan(vPosXZ.y, vPosXZ.x);
          float wave = 0.24 * sin(a * 7.0 + 0.6) + 0.16 * cos(a * 13.0 - 0.9);
          float u = clamp((r - (4.4 + wave)) / 2.2, 0.0, 1.0);
          float inner = smoothstep(0.0, 0.22, u);
          float outer = pow(max(1.0 - u, 1e-5), 1.65);
          float breakUp = 0.72 + 0.28 * sin(a * 19.0 + r * 4.5);
          float alpha = clamp(inner * outer * breakUp * 0.42, 0.0, 1.0);
          vec3 foamCol = clamp(vec3(0.84, 0.91, 0.96), vec3(0.0), vec3(1.0));
          gl_FragColor = vec4(foamCol, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
      fog: false
    })
  );

  // -------------------------------------------------------------------------
  // 1. Sculpted Rocky Breakwater / Island (y: -1.6 .. +1.35, colliderR = 5.6)
  // -------------------------------------------------------------------------
  const islandGroup = new THREE.Group();
  islandGroup.name = 'breakwaterIsland';

  // Central craggy granite/basalt bedrock island
  const islandGeo = createDisplacedRockGeo(
    new THREE.IcosahedronGeometry(1.0, 3),
    4.65,
    1.52,
    4.45,
    11,
    { flattenTopY: 1.24, flattenBottomY: -1.6, ridgeAmp: 0.2, noiseAmp: 0.12 }
  );
  // Shift down slightly so top terrace shoulder sits at y ~ 1.24 and base drops to -1.6
  islandGeo.translate(0, -0.06, 0);
  const ipos = islandGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ipos.count; i++) {
    const iy = ipos.getY(i);
    if (iy < -1.58) ipos.setY(i, -1.6);
    if (iy > 1.28) ipos.setY(i, 1.28);
  }
  ipos.needsUpdate = true;
  islandGeo.computeVertexNormals();
  const islandMesh = markShadow(new THREE.Mesh(islandGeo, bedrockMat), true, true);
  islandGroup.add(islandMesh);

  // Flattened dressed-stone masonry terrace plateau at y = +1.25
  const terrace = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(3.26, 3.68, 0.56, 16), stoneMat), true, true);
  terrace.position.y = 0.97; // top at y = 1.25
  islandGroup.add(terrace);

  // Low segmented perimeter stone curb rim (y = 1.20 .. 1.35) open on the -X landing steps side
  const curbGeo = new THREE.BoxGeometry(0.92, 0.18, 0.42);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    // Leave harbor-side landing step opening clear around -X (angle = -PI/2 in sin/cos space)
    const dirX = Math.sin(a);
    const dirZ = Math.cos(a);
    if (dirX < -0.78 && Math.abs(dirZ) < 0.6) continue;
    const curb = markShadow(new THREE.Mesh(curbGeo, darkStoneMat), true, true);
    curb.position.set(dirX * 3.16, 1.26, dirZ * 3.16);
    curb.rotation.y = a;
    islandGroup.add(curb);
  }

  // Dark wet tidal rock collar (y ∈ [-0.2, 0.35])
  const wetCollarGeo = createDisplacedRockGeo(
    new THREE.CylinderGeometry(4.35, 5.18, 0.55, 28, 2),
    1.0,
    1.0,
    1.0,
    29,
    { flattenTopY: 0.275, flattenBottomY: -0.275, ridgeAmp: 0.16, noiseAmp: 0.08 }
  );
  wetCollarGeo.translate(0, 0.075, 0); // spans [-0.2, +0.35]
  const wetCollar = markShadow(new THREE.Mesh(wetCollarGeo, wetRockMat), false, true);
  islandGroup.add(wetCollar);

  // Subtle translucent sea-foam wash ring at y = +0.03
  const foamGeo = new THREE.RingGeometry(4.1, 6.85, 64, 3);
  foamGeo.rotateX(-Math.PI * 0.5);
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = 0.03;
  foamRing.renderOrder = 2;
  foamRing.castShadow = false;
  foamRing.receiveShadow = false;
  foamRing.raycast = () => {};
  islandGroup.add(foamRing);

  // 14 jagged wave-breaker reef boulders around the breakwater perimeter
  const boulderCount = 16;
  for (let i = 0; i < boulderCount; i++) {
    const baseAngle = (i / boulderCount) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    const bx = Math.sin(baseAngle);
    const bz = Math.cos(baseAngle);
    // Keep the landing steps channel on -X unobstructed
    if (bx < -0.84 && Math.abs(bz) < 0.42) continue;
    const dist = 4.25 + rng() * 0.92;
    const sx = 0.58 + rng() * 0.46;
    const sy = 0.62 + rng() * 0.58;
    const sz = 0.54 + rng() * 0.46;
    const bGeo = createDisplacedRockGeo(
      new THREE.DodecahedronGeometry(1.0, 1),
      sx,
      sy,
      sz,
      100 + i * 17,
      { flattenBottomY: -0.95, ridgeAmp: 0.24, noiseAmp: 0.16 }
    );
    const mat = i % 3 === 0 ? wetRockMat : bedrockMat;
    const boulder = markShadow(new THREE.Mesh(bGeo, mat), true, true);
    boulder.position.set(bx * dist, 0.12 + rng() * 0.26, bz * dist);
    boulder.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
    islandGroup.add(boulder);
  }

  // Stepped stone breakwater arms sheltering the harbor side (-X arcs)
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < 4; s++) {
      const a = Math.PI + side * (0.48 + s * 0.22); // around -X (using x = cos(a), z = sin(a))
      const armR = 4.65 + s * 0.22;
      const blockH = 1.95 - s * 0.22;
      const block = markShadow(
        new THREE.Mesh(new THREE.BoxGeometry(1.05, blockH, 0.92), s % 2 === 0 ? stoneMat : darkStoneMat),
        true,
        true
      );
      block.position.set(Math.cos(a) * armR, blockH * 0.5 - 0.95, Math.sin(a) * armR);
      block.rotation.y = -a;
      const cap = markShadow(new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.02), darkStoneMat), false, true);
      cap.position.set(block.position.x, blockH - 0.95 + 0.06, block.position.z);
      cap.rotation.y = -a;
      islandGroup.add(block, cap);
    }
  }

  // Carved stone landing steps on the harbor-facing (-X) side
  const stepCount = 5;
  for (let s = 0; s < stepCount; s++) {
    const t = s / (stepCount - 1);
    const sx = -3.32 - t * 1.68;
    const topY = 1.18 - t * 0.96;
    const stepH = topY + 0.45;
    const step = markShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.56, stepH, 1.48), s % 2 === 0 ? stoneMat : darkStoneMat),
      true,
      true
    );
    step.position.set(sx, topY - stepH * 0.5, 0);
    islandGroup.add(step);
  }
  // Low flanking stone cheek walls beside landing steps
  for (const sz of [-0.84, 0.84] as const) {
    const cheek = markShadow(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 0.24), darkStoneMat), true, true);
    cheek.position.set(-4.16, 0.42, sz);
    cheek.rotation.z = 0.24;
    islandGroup.add(cheek);
  }

  // Weathered timber mooring posts + rope coil near the landing steps
  const addMooringPost = (px: number, pz: number, h: number) => {
    const post = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, h, 8), localTimberMat), true, true);
    post.position.set(px, h * 0.5 - 0.25, pz);
    const cap = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.08, 8), ironMat), false, true);
    cap.position.set(px, h - 0.25 + 0.03, pz);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.07, 8), ironMat);
    band.position.set(px, h - 0.52, pz);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 6, 12), ropeMat);
    rope.rotation.x = Math.PI * 0.5;
    rope.position.set(px, h - 0.68, pz);
    islandGroup.add(post, cap, band, rope);
  };
  addMooringPost(-4.85, -1.24, 1.48);
  addMooringPost(-4.52, 1.24, 1.18);

  group.add(islandGroup);

  // -------------------------------------------------------------------------
  // 2. Bastion Plinth (createCastleTower => counts.castle_tower >= 17)
  // -------------------------------------------------------------------------
  const bastion = createCastleTower({
    radius: 2.45,
    height: 4.2,
    stoneMat,
    darkStoneMat,
    roofMat: opts.roofMat,
    windowGlowMat: lanternGlowMat,
    metalMat: ironMat,
    hasSpire: false,
    hasBanner: false,
    hasPennant: false,
    radialSegments: 14,
    windowCount: 3,
    pilasterCount: 6
  });
  bastion.position.y = 1.15;
  group.add(bastion);

  // -------------------------------------------------------------------------
  // 3. Tapered Multi-Course Lighthouse Tower Shaft (y = 5.15 .. 15.6)
  // -------------------------------------------------------------------------
  const shaftY0 = 5.15;
  const shaftY1 = 15.6;
  const shaftR = (y: number): number =>
    THREE.MathUtils.lerp(2.22, 1.48, (y - shaftY0) / (shaftY1 - shaftY0));

  const courses: Array<{ y0: number; y1: number; mat: THREE.Material }> = [
    { y0: 5.15, y1: 7.15, mat: plasterMat },
    { y0: 7.15, y1: 8.95, mat: crimsonBandMat },
    { y0: 8.95, y1: 11.25, mat: plasterMat },
    { y0: 11.25, y1: 12.95, mat: crimsonBandMat },
    { y0: 12.95, y1: 14.85, mat: plasterMat },
    { y0: 14.85, y1: 15.6, mat: stoneMat }
  ];
  for (const c of courses) {
    const h = c.y1 - c.y0;
    const seg = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(shaftR(c.y1), shaftR(c.y0), h, 20), c.mat),
      true,
      true
    );
    seg.position.y = c.y0 + h * 0.5;
    group.add(seg);
  }

  // Dressed-stone stringcourse rings between courses
  for (const ry of [7.15, 8.95, 11.25, 12.95, 14.85]) {
    const r = shaftR(ry);
    const ring = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(r + 0.1, r + 0.11, 0.2, 20), darkStoneMat),
      true,
      true
    );
    ring.position.y = ry;
    group.add(ring);
  }

  // Spiraling warm arrow-slit windows ascending the tower shaft
  const slitHeights = [6.35, 8.15, 10.1, 12.05, 13.95];
  for (let i = 0; i < slitHeights.length; i++) {
    const wy = slitHeights[i];
    const wa = -Math.PI * 0.45 + i * 1.32;
    const wr = shaftR(wy) - 0.03;
    addMullionedWindow(
      group,
      Math.sin(wa) * wr,
      wy,
      Math.cos(wa) * wr,
      wa,
      0.3,
      0.82,
      ironMat,
      darkStoneMat,
      lanternGlowMat,
      true
    );
  }

  // -------------------------------------------------------------------------
  // 4. Gallery Deck & Wrought-Iron Railing (y = 15.6 .. 16.45)
  // -------------------------------------------------------------------------
  const cornice = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(2.14, 1.48, 0.42, 20), darkStoneMat),
    true,
    true
  );
  cornice.position.y = 15.81;
  const gallerySlab = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(2.24, 2.16, 0.16, 20), stoneMat),
    true,
    true
  );
  gallerySlab.position.y = 16.04;
  group.add(cornice, gallerySlab);

  const deckCorbelGeo = new THREE.BoxGeometry(0.24, 0.36, 0.42);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const cb = markShadow(new THREE.Mesh(deckCorbelGeo, darkStoneMat), false, true);
    cb.position.set(Math.sin(a) * 1.72, 15.54, Math.cos(a) * 1.72);
    cb.rotation.y = a;
    group.add(cb);
  }

  const railTop = markShadow(new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.048, 6, 28), ironMat), false, true);
  railTop.rotation.x = Math.PI * 0.5;
  railTop.position.y = 16.45;
  const railMid = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.03, 6, 28), ironMat);
  railMid.rotation.x = Math.PI * 0.5;
  railMid.position.y = 16.26;
  group.add(railTop, railMid);

  const stanchionGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.42, 6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const st = new THREE.Mesh(stanchionGeo, ironMat);
    st.position.set(Math.cos(a) * 2.14, 16.25, Math.sin(a) * 2.14);
    group.add(st);
  }

  // -------------------------------------------------------------------------
  // 5. Glazed Lantern Room & Cupola Spire (y = 16.0 .. 19.9, lanternY = 17.0)
  // -------------------------------------------------------------------------
  const lanternBase = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.42, 18), ironMat),
    true,
    true
  );
  lanternBase.position.y = 16.21;
  group.add(lanternBase);

  const glassDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22, 1.22, 1.26, 20, 1, true),
    outerGlassMat
  );
  glassDrum.position.y = lanternY + 0.03;
  glassDrum.renderOrder = 3;
  glassDrum.raycast = () => {};
  group.add(glassDrum);

  // Subtle glowing warm trim rings referencing caller's lanternGlowMat
  for (const gy of [16.46, 17.58]) {
    const glowTrim = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.035, 6, 20), lanternGlowMat);
    glowTrim.rotation.x = Math.PI * 0.5;
    glowTrim.position.y = gy;
    group.add(glowTrim);
  }

  // Multi-mullion wrought-iron lantern cage
  for (const ry of [16.42, 17.03, 17.65]) {
    const cageRing = markShadow(new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.052, 6, 24), ironMat), false, true);
    cageRing.rotation.x = Math.PI * 0.5;
    cageRing.position.y = ry;
    group.add(cageRing);
  }
  const mullionGeo = new THREE.CylinderGeometry(0.04, 0.042, 1.28, 6);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const m = markShadow(new THREE.Mesh(mullionGeo, ironMat), false, true);
    m.position.set(Math.cos(a) * 1.25, 17.03, Math.sin(a) * 1.25);
    group.add(m);
  }

  // Upper cornice cap & flared crimson-copper cupola spire + turned brass finial (apex y = 19.9)
  const lanternCap = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.32, 0.24, 18), ironMat),
    true,
    true
  );
  lanternCap.position.y = 17.74;
  group.add(lanternCap);

  const cupola = markShadow(
    new THREE.Mesh(createFlaredSpireRoofGeo(1.36, 1.56, 16, 1.18), copperRoofMat),
    true,
    true
  );
  cupola.position.y = 17.8;
  group.add(cupola);

  const finialPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.06),
    new THREE.Vector2(0.07, 0.14),
    new THREE.Vector2(0.12, 0.24),
    new THREE.Vector2(0.035, 0.42),
    new THREE.Vector2(0.015, 0.58),
    new THREE.Vector2(0.0, 0.62)
  ];
  const finial = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 10), brassMat);
  finial.position.y = 19.28; // apex y = 19.90
  group.add(finial);

  // -------------------------------------------------------------------------
  // 6. Stationary Beacon Light + Rotating Volumetric Fresnel Light Beams
  // -------------------------------------------------------------------------
  const pointLight = new THREE.PointLight('#ffd275', 6.5, 72);
  pointLight.position.set(0, lanternY, 0);
  group.add(pointLight);

  const innerFresnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.64, 0.64, 0.88, 16, 1, true),
    fresnelDrumMat
  );
  innerFresnel.position.y = lanternY;
  innerFresnel.renderOrder = 3;
  innerFresnel.raycast = () => {};
  group.add(innerFresnel);

  const beaconPivot = new THREE.Group();
  beaconPivot.name = 'beaconPivot';
  beaconPivot.position.set(0, lanternY, 0);

  // Rotating brass optic carriage + incandescent core
  const lensFrameRingGeo = new THREE.TorusGeometry(0.36, 0.042, 6, 16);
  for (const sx of [-1, 1] as const) {
    const bezel = new THREE.Mesh(lensFrameRingGeo, brassMat);
    bezel.rotation.y = Math.PI * 0.5;
    bezel.position.x = sx * 0.44;
    beaconPivot.add(bezel);

    const bullseye = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), beaconCoreMat);
    bullseye.scale.set(0.42, 1.0, 1.0);
    bullseye.position.x = sx * 0.42;
    bullseye.raycast = () => {};
    beaconPivot.add(bullseye);
  }
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.94, 8), ironMat);
  const coreBulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), beaconCoreMat);
  coreBulb.raycast = () => {};
  const carriageStrap = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.032, 6, 20), brassMat);
  beaconPivot.add(spindle, coreBulb, carriageStrap);

  // Beam shader materials (returned to caller for uTime animation)
  const coreBeamMat = createVolumetricBeamMaterial({
    opacity: 0.34,
    nearColor: '#fff2c2',
    farColor: '#ffb347',
    edgePower: 1.65,
    falloffPower: 1.45
  });
  const hazeBeamMat = createVolumetricBeamMaterial({
    opacity: 0.14,
    nearColor: '#ffe9b0',
    farColor: '#ffb347',
    edgePower: 1.65,
    falloffPower: 1.45
  });
  const counterBeamMat = createVolumetricBeamMaterial({
    opacity: 0.16,
    nearColor: '#fff2c2',
    farColor: '#ffb347',
    edgePower: 1.65,
    falloffPower: 1.45
  });
  const beamMaterials: THREE.ShaderMaterial[] = [coreBeamMat, hazeBeamMat, counterBeamMat];

  // Primary coaxial volumetric beams pointing along +X, pitched ~0.12 rad downward toward harbor water
  const primaryBeamGroup = new THREE.Group();
  primaryBeamGroup.position.set(0.35, 0, 0);
  primaryBeamGroup.rotation.z = -0.12;

  const coreBeamGeo = new THREE.CylinderGeometry(0.36, 3.6, 42, 24, 1, true);
  coreBeamGeo.translate(0, -21, 0);
  coreBeamGeo.rotateZ(Math.PI * 0.5); // narrow end (uv.y = 1) at x = 0, wide end (uv.y = 0) at x = +42
  coreBeamGeo.computeBoundingSphere();
  const coreBeamMesh = new THREE.Mesh(coreBeamGeo, coreBeamMat);
  coreBeamMesh.renderOrder = 4;
  coreBeamMesh.castShadow = false;
  coreBeamMesh.receiveShadow = false;
  coreBeamMesh.raycast = () => {};

  const hazeBeamGeo = new THREE.CylinderGeometry(0.68, 10.2, 66, 28, 1, true);
  hazeBeamGeo.translate(0, -33, 0);
  hazeBeamGeo.rotateZ(Math.PI * 0.5); // narrow end at x = 0, wide end at x = +66
  hazeBeamGeo.computeBoundingSphere();
  const hazeBeamMesh = new THREE.Mesh(hazeBeamGeo, hazeBeamMat);
  hazeBeamMesh.renderOrder = 4;
  hazeBeamMesh.castShadow = false;
  hazeBeamMesh.receiveShadow = false;
  hazeBeamMesh.raycast = () => {};

  primaryBeamGroup.add(coreBeamMesh, hazeBeamMesh);
  beaconPivot.add(primaryBeamGroup);

  // Softer opposite twin-optic counter-beam along -X, also pitched ~0.12 rad downward
  const counterBeamGroup = new THREE.Group();
  counterBeamGroup.position.set(-0.35, 0, 0);
  counterBeamGroup.rotation.z = 0.12;

  const counterBeamGeo = new THREE.CylinderGeometry(0.32, 3.2, 24, 22, 1, true);
  counterBeamGeo.translate(0, -12, 0);
  counterBeamGeo.rotateZ(-Math.PI * 0.5); // narrow end at x = 0, wide end at x = -24
  counterBeamGeo.computeBoundingSphere();
  const counterBeamMesh = new THREE.Mesh(counterBeamGeo, counterBeamMat);
  counterBeamMesh.renderOrder = 4;
  counterBeamMesh.castShadow = false;
  counterBeamMesh.receiveShadow = false;
  counterBeamMesh.raycast = () => {};

  counterBeamGroup.add(counterBeamMesh);
  beaconPivot.add(counterBeamGroup);

  group.add(beaconPivot);

  return {
    group,
    beaconPivot,
    beamMaterials,
    lanternY,
    colliderRadius
  };
}

