import * as THREE from 'three';
import { OreVeinType, createOreVeinMaterial } from './ecosystemClusters';
import { applyTwilightShader } from '../renderer/TwilightShader';

export type FantasyTreeKind = 'oak' | 'willow' | 'maple' | 'yew' | 'pine' | 'magic';

/** Deterministic [0, 1) pseudo-random generator (mulberry32). */
export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed * 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.31) * 43758.5453;
  return n - Math.floor(n);
}

function markShadow(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Clamp emissive intensity so bloom/tone-mapping passes never see NaN/Inf. */
export function clampEmissiveIntensity(value: number): number {
  return Math.max(0, Math.min(8.0, value));
}

export interface TaperedTubeOptions {
  curve: THREE.CatmullRomCurve3;
  tubularSegments?: number;
  radialSegments?: number;
  radiusStart: number;
  radiusEnd: number;
  /** Subtle spiral twist in radians applied along the trunk length. */
  twistRadians?: number;
  /** Radial bark ridge undulation amplitude (0 = smooth). */
  ridgeAmp?: number;
  /** Seed for deterministic organic ridge variation. */
  seed?: number;
  /** Extra base flare multiplier at t = 0. */
  baseFlare?: number;
}

/**
 * Builds a tapered, twisted organic tubular geometry along a Catmull-Rom curve.
 * Suitable for gnarled tree trunks, secondary limbs, and arching root buttresses.
 */
export function createTaperedTwistedTubeGeo(opts: TaperedTubeOptions): THREE.BufferGeometry {
  const tubularSegs = opts.tubularSegments ?? 12;
  const radialSegs = opts.radialSegments ?? 10;
  const twist = opts.twistRadians ?? 0.65;
  const ridgeAmp = opts.ridgeAmp ?? 0.08;
  const seed = opts.seed ?? 1.0;
  const baseFlare = opts.baseFlare ?? 1.24;

  const geo = new THREE.TubeGeometry(opts.curve, tubularSegs, 1.0, radialSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringSize = radialSegs + 1;

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = opts.curve.getPointAt(t);
    const flare = t < 0.22 ? THREE.MathUtils.lerp(baseFlare, 1.0, t / 0.22) : 1.0;
    const baseR = THREE.MathUtils.lerp(opts.radiusStart, opts.radiusEnd, Math.pow(t, 0.88)) * flare;
    const twistAngle = twist * t;

    for (let j = 0; j < ringSize; j++) {
      const idx = i * ringSize + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      const len = Math.hypot(vx, vy, vz) || 1;
      const ang = (j / radialSegs) * Math.PI * 2 + twistAngle;
      const ridge =
        1.0 +
        ridgeAmp * (Math.sin(ang * 4 + t * 5.0 + seed) * 0.6 + Math.cos(ang * 7 - t * 3.0 + seed * 1.7) * 0.4);
      const r = baseR * ridge;
      pos.setXYZ(idx, center.x + (vx / len) * r, center.y + (vy / len) * r, center.z + (vz / len) * r);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds arched, tapered flared root buttresses around a tree base so trunks
 * anchor firmly into uneven terrain.
 */
export function createFlaredRoots(
  barkMat: THREE.Material,
  scale = 1.0,
  seed = 1.0,
  count = 5
): THREE.Group {
  const roots = new THREE.Group();
  roots.name = 'flaredRoots';
  const rng = createSeededRng(seed * 13.7 + 3.1);

  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.42;
    const reach = (0.58 + rng() * 0.34) * scale;
    const startH = (0.28 + rng() * 0.22) * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.1 * scale, startH, Math.sin(ang) * 0.1 * scale),
      new THREE.Vector3(Math.cos(ang) * reach * 0.52, startH * 0.38, Math.sin(ang) * reach * 0.52),
      new THREE.Vector3(Math.cos(ang) * reach, -0.09 * scale, Math.sin(ang) * reach)
    ]);
    const rootGeo = createTaperedTwistedTubeGeo({
      curve,
      tubularSegments: 7,
      radialSegments: 6,
      radiusStart: (0.12 + rng() * 0.04) * scale,
      radiusEnd: 0.025 * scale,
      twistRadians: 0.35,
      ridgeAmp: 0.06,
      seed: seed + i * 2.3,
      baseFlare: 1.08
    });
    roots.add(markShadow(new THREE.Mesh(rootGeo, barkMat)));
  }
  return roots;
}

/**
 * Builds a layered, vertex-displaced organic foliage cluster geometry with
 * upward-biased soft normals so golden-hour rim light and twilight shadows
 * carve chunky, painterly Twilight Princess / FFX silhouettes (never smooth spheres).
 */
export function createDisplacedCanopyClusterGeo(
  radius: number,
  seed: number,
  detail = 2,
  squashY = 0.72
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    // Multi-frequency organic clump lobes + subtle facet break-up
    const clump =
      0.86 +
      0.16 * Math.sin(nx * 3.8 + seed * 1.4) * Math.cos(nz * 3.6 - seed * 0.9) +
      0.11 * Math.cos(ny * 4.5 + nx * 2.4 + seed * 2.1) +
      0.06 * (hash3(Math.round(nx * 8), Math.round(ny * 8), Math.round(nz * 8), seed) - 0.5);

    // Slightly flatten underside of foliage shelf for classic console-era silhouette
    const underFlatten = ny < 0 ? 0.72 : 1.04;
    pos.setXYZ(i, x * clump, y * clump * squashY * underFlatten, z * clump);
  }

  geo.computeVertexNormals();
  // Gently bias normals upward for fuller twilight sky bounce & softer undersides
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < norm.count; i++) {
    tmp.set(norm.getX(i), norm.getY(i) + 0.32, norm.getZ(i)).normalize();
    norm.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  return geo;
}

/**
 * Builds a drooping serrated evergreen bough tier cluster for pines/yews
 * (replaces primitive smooth cones with layered scalloped, displaced bough skirts).
 */
export function createEvergreenBoughTierGeo(
  outerRadius: number,
  height: number,
  seed: number,
  lobes = 7
): THREE.BufferGeometry {
  const radialSegs = lobes * 3;
  const heightSegs = 3;
  const geo = new THREE.CylinderGeometry(outerRadius * 0.14, outerRadius, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const hNorm = (y + height * 0.5) / Math.max(0.001, height); // 0 = bottom, 1 = top

    if (r > 0.001) {
      const scallop = 0.76 + 0.28 * Math.pow(Math.abs(Math.cos(ang * lobes * 0.5 + seed)), 0.75);
      const jitter = 0.92 + 0.14 * Math.sin(ang * (lobes + 2) + seed * 1.9 + hNorm * 3.0);
      const archCurve = 1.0 + (1.0 - hNorm) * (1.0 - hNorm) * 0.18;
      const mul = scallop * jitter * archCurve;
      const droopY = (1.0 - hNorm) * -0.14 * outerRadius * Math.pow(Math.abs(Math.cos(ang * lobes * 0.5 + seed)), 1.2);
      pos.setXYZ(i, x * mul, y + droopY, z * mul);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single gracefully arched, tapered weeping willow frond cluster ribbon.
 */
function createWillowFrondGeo(width: number, length: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 2, 5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Shift origin to top edge so frond hangs down from branch anchor
    const drop = 0.5 - y / length; // 0 = top, 1 = bottom tip
    const taper = THREE.MathUtils.lerp(0.85, 0.28, Math.pow(drop, 1.35));
    const bowOut = Math.sin(drop * Math.PI * 0.85) * 0.18 * length;
    const sway = Math.sin(drop * 4.2 + seed) * 0.05 * width;
    pos.setXYZ(i, x * taper + sway, -drop * length, bowOut);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface SculptedTreeOptions {
  kind: FantasyTreeKind;
  scale?: number;
  seed?: number;
  barkMat: THREE.Material;
  foliageMat: THREE.Material;
  /** Optional canopy crown material override (e.g. brighter upper crown on willows). */
  crownFoliageMat?: THREE.Material;
  /** Number of evergreen bough tiers for pine/yew trees. */
  tierCount?: number;
  /** Show flared root buttresses at base. Default true. */
  withRoots?: boolean;
}

/**
 * Creates a sculpted Twilight Princess / FFX tree with a multi-segment tapered,
 * twisted trunk, flared roots, arched secondary branches, and layered,
 * vertex-displaced organic foliage canopies (including weeping willow fronds).
 */
export function createSculptedTree(opts: SculptedTreeOptions): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const seed = opts.seed ?? 1.0;
  const kind = opts.kind;
  const rng = createSeededRng(seed * 7.3 + kind.length * 19.1);
  const group = new THREE.Group();
  group.userData.assetType = 'sculpted_tree';
  group.userData.treeKind = kind;

  if (kind === 'pine' || kind === 'yew') {
    const tierCount = opts.tierCount ?? (kind === 'yew' ? 6 : 5);
    const trunkH = (kind === 'yew' ? 3.9 : 3.7) * scale;
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.08, 0),
      new THREE.Vector3((rng() - 0.5) * 0.16 * scale, trunkH * 0.34, (rng() - 0.5) * 0.14 * scale),
      new THREE.Vector3((rng() - 0.5) * 0.14 * scale, trunkH * 0.68, (rng() - 0.5) * 0.12 * scale),
      new THREE.Vector3(0, trunkH, 0)
    ]);
    const trunk = markShadow(
      new THREE.Mesh(
        createTaperedTwistedTubeGeo({
          curve: tCurve,
          tubularSegments: 12,
          radialSegments: 9,
          radiusStart: 0.24 * scale,
          radiusEnd: 0.042 * scale,
          twistRadians: 0.72,
          ridgeAmp: 0.1,
          seed,
          baseFlare: 1.32
        }),
        opts.barkMat
      )
    );
    group.add(trunk);
    if (opts.withRoots !== false) {
      group.add(createFlaredRoots(opts.barkMat, scale * 0.98, seed, 5));
    }

    // Layered scalloped, displaced evergreen bough tiers (never primitive smooth cones)
    for (let t = 0; t < tierCount; t++) {
      const tf = t / Math.max(1, tierCount - 1);
      const tierR = THREE.MathUtils.lerp(1.48, 0.46, tf) * scale * (kind === 'yew' ? 1.08 : 1.0);
      const tierH = THREE.MathUtils.lerp(1.08, 0.72, tf) * scale;
      const tierY = (1.28 + tf * 2.48) * scale;
      const tierGeo = createEvergreenBoughTierGeo(tierR, tierH, seed + t * 2.7, t === tierCount - 1 ? 5 : 7);
      const tierMesh = markShadow(new THREE.Mesh(tierGeo, opts.foliageMat));
      tierMesh.userData.occludable = true;
      tierMesh.position.set(
        (rng() - 0.5) * 0.09 * scale,
        tierY,
        (rng() - 0.5) * 0.09 * scale
      );
      tierMesh.rotation.y = t * 0.92 + rng() * 0.4;
      group.add(tierMesh);
    }

    // Irregular vertex-displaced crown cluster capping the apex
    const apexCluster = markShadow(
      new THREE.Mesh(createDisplacedCanopyClusterGeo(0.42 * scale, seed + 11.4, 1, 1.32), opts.foliageMat)
    );
    apexCluster.userData.occludable = true;
    apexCluster.position.y = trunkH + 0.12 * scale;
    group.add(apexCluster);
    return group;
  }

  if (kind === 'willow') {
    const leanX = 0.22 * scale;
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.08, 0),
      new THREE.Vector3(leanX * 0.42, 0.95 * scale, -0.06 * scale),
      new THREE.Vector3(leanX * 1.15, 1.92 * scale, 0.05 * scale),
      new THREE.Vector3(leanX, 2.58 * scale, 0)
    ]);
    group.add(
      markShadow(
        new THREE.Mesh(
          createTaperedTwistedTubeGeo({
            curve: tCurve,
            tubularSegments: 12,
            radialSegments: 10,
            radiusStart: 0.3 * scale,
            radiusEnd: 0.12 * scale,
            twistRadians: 0.95,
            ridgeAmp: 0.11,
            seed,
            baseFlare: 1.34
          }),
          opts.barkMat
        )
      )
    );
    if (opts.withRoots !== false) {
      group.add(createFlaredRoots(opts.barkMat, scale * 1.12, seed + 1.3, 6));
    }

    const crownMat = opts.crownFoliageMat ?? opts.foliageMat;
    const branchCount = 6;
    const frondGeo = createWillowFrondGeo(0.44 * scale, 1.95 * scale, seed);
    const frondMat =
      opts.foliageMat instanceof THREE.MeshStandardMaterial
        ? opts.foliageMat.clone()
        : opts.foliageMat;
    if (frondMat instanceof THREE.MeshStandardMaterial) {
      frondMat.side = THREE.DoubleSide;
    }

    // Arching crown boughs + layered displaced crown canopy domes + cascading fronds
    for (let i = 0; i < branchCount; i++) {
      const ang = (i / branchCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      const tipX = leanX + Math.cos(ang) * 1.24 * scale;
      const tipZ = Math.sin(ang) * 1.24 * scale;
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(leanX * 0.92, 2.15 * scale, 0),
        new THREE.Vector3(leanX + Math.cos(ang) * 0.68 * scale, 2.74 * scale, Math.sin(ang) * 0.68 * scale),
        new THREE.Vector3(tipX, 2.48 * scale, tipZ)
      ]);
      group.add(
        markShadow(
          new THREE.Mesh(
            createTaperedTwistedTubeGeo({
              curve: bCurve,
              tubularSegments: 8,
              radialSegments: 7,
              radiusStart: 0.095 * scale,
              radiusEnd: 0.03 * scale,
              twistRadians: 0.4,
              ridgeAmp: 0.07,
              seed: seed + i * 1.7,
              baseFlare: 1.05
            }),
            opts.barkMat
          )
        )
      );

      // Displaced crown sub-lobe perched along arching bough
      const lobe = markShadow(
        new THREE.Mesh(createDisplacedCanopyClusterGeo(0.68 * scale, seed + i * 3.1, 2, 0.58), crownMat)
      );
      lobe.userData.occludable = true;
      lobe.position.set(
        leanX + Math.cos(ang) * 0.72 * scale,
        2.72 * scale + (i % 2) * 0.14 * scale,
        Math.sin(ang) * 0.72 * scale
      );
      group.add(lobe);
    }

    // Central upper displaced crown mound
    const cap = markShadow(
      new THREE.Mesh(createDisplacedCanopyClusterGeo(0.95 * scale, seed + 21.0, 2, 0.62), crownMat)
    );
    cap.userData.occludable = true;
    cap.position.set(leanX, 2.86 * scale, 0);
    group.add(cap);

    // 14 weeping willow frond clusters draping organically around the outer crown rim
    const frondCount = 14;
    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2 + rng() * 0.14;
      const rad = (0.96 + (i % 2) * 0.24) * scale;
      const frond = markShadow(new THREE.Mesh(frondGeo, frondMat), true, true);
      frond.userData.occludable = true;
      const fs = 0.88 + rng() * 0.34;
      frond.scale.set(fs, 0.86 + rng() * 0.32, 1);
      frond.position.set(
        leanX + Math.cos(ang) * rad,
        2.58 * scale + (i % 3) * 0.09 * scale,
        Math.sin(ang) * rad
      );
      frond.rotation.order = 'YXZ';
      frond.rotation.y = -ang + Math.PI * 0.5;
      frond.rotation.x = 0.08 + (rng() - 0.5) * 0.1;
      group.add(frond);
    }
    group.userData.frondCount = frondCount;
    return group;
  }

  // Broadleaf sculpted archetypes: oak, maple, magic
  const trunkH = (kind === 'magic' ? 2.68 : 2.38) * scale;
  const trunkTwist = kind === 'magic' ? 1.25 : 0.82;
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3((rng() - 0.5) * 0.26 * scale, trunkH * 0.34, (rng() - 0.5) * 0.22 * scale),
    new THREE.Vector3((rng() - 0.5) * 0.24 * scale, trunkH * 0.72, (rng() - 0.5) * 0.2 * scale),
    new THREE.Vector3(0, trunkH, 0)
  ]);
  group.add(
    markShadow(
      new THREE.Mesh(
        createTaperedTwistedTubeGeo({
          curve: tCurve,
          tubularSegments: 12,
          radialSegments: 10,
          radiusStart: (kind === 'magic' ? 0.34 : 0.31) * scale,
          radiusEnd: 0.135 * scale,
          twistRadians: trunkTwist,
          ridgeAmp: 0.11,
          seed,
          baseFlare: 1.32
        }),
        opts.barkMat
      )
    )
  );
  if (opts.withRoots !== false) {
    group.add(createFlaredRoots(opts.barkMat, scale * 1.15, seed + 0.9, 5));
  }

  const branchSpecs: Array<[number, number, number, number]> = [
    [0, trunkH + 0.72 * scale, 0, (kind === 'magic' ? 1.08 : 0.98) * scale],
    [-0.92 * scale, trunkH + 0.12 * scale, 0.42 * scale, 0.78 * scale],
    [0.88 * scale, trunkH + 0.18 * scale, -0.32 * scale, 0.76 * scale],
    [0.24 * scale, trunkH + 0.3 * scale, 0.86 * scale, 0.72 * scale],
    [-0.28 * scale, trunkH + 0.28 * scale, -0.82 * scale, 0.74 * scale],
    [0.54 * scale, trunkH + 0.58 * scale, 0.44 * scale, 0.66 * scale]
  ];

  for (let i = 1; i < branchSpecs.length; i++) {
    const [bx, by, bz] = branchSpecs[i];
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, trunkH * 0.64, 0),
      new THREE.Vector3(bx * 0.52, (trunkH * 0.64 + by) * 0.52, bz * 0.52),
      new THREE.Vector3(bx * 0.92, by - 0.18 * scale, bz * 0.92)
    ]);
    group.add(
      markShadow(
        new THREE.Mesh(
          createTaperedTwistedTubeGeo({
            curve: bCurve,
            tubularSegments: 9,
            radialSegments: 7,
            radiusStart: 0.125 * scale,
            radiusEnd: 0.042 * scale,
            twistRadians: 0.45,
            ridgeAmp: 0.07,
            seed: seed + i * 2.1,
            baseFlare: 1.08
          }),
          opts.barkMat
        )
      )
    );
  }

  for (let i = 0; i < branchSpecs.length; i++) {
    const [ax, ay, az, r] = branchSpecs[i];
    const clusterGeo = createDisplacedCanopyClusterGeo(r, seed + i * 3.7, 2, i === 0 ? 0.74 : 0.66);
    const cluster = markShadow(new THREE.Mesh(clusterGeo, opts.foliageMat));
    cluster.userData.occludable = true;
    cluster.position.set(ax, ay, az);
    cluster.rotation.y = rng() * Math.PI * 2;
    group.add(cluster);
  }

  if (kind === 'magic') {
    const wispMat = new THREE.MeshStandardMaterial({
      color: '#a8e8ff',
      emissive: '#38bdf8',
      emissiveIntensity: clampEmissiveIntensity(1.85),
      roughness: 0.2
    });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + seed;
      const wisp = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * scale, 0), wispMat);
      wisp.position.set(Math.cos(ang) * 1.15 * scale, trunkH + (0.45 + (i % 2) * 0.45) * scale, Math.sin(ang) * 1.15 * scale);
      group.add(wisp);
    }
  }

  return group;
}

/**
 * Builds a faceted, displaced craggy boulder geometry with stratified cliff ridges
 * and a flat seated underside so rocks ground cleanly into terrain.
 */
export function createCragBoulderGeo(
  radius: number,
  seed: number,
  detail = 2,
  squashY = 0.82
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    // Stratified shelves + sharp angular fracture planes
    const strata = Math.sin(ny * 6.4 + seed * 1.3) * 0.08;
    const crag =
      0.84 +
      0.19 * Math.sin(nx * 3.4 + seed * 1.7) * Math.cos(nz * 3.1 - seed * 0.9) +
      0.11 * Math.cos(ny * 4.2 + nx * 2.1 + seed) +
      strata;
    // Gently facet the lower base so boulder seats firmly
    const baseY = ny < -0.35 ? -0.46 * radius * squashY : y * crag * squashY;
    pos.setXYZ(i, x * crag, baseY, z * crag);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface OreBoulderOptions {
  type: OreVeinType;
  stoneMat: THREE.Material;
  veinMat?: THREE.Material;
  scale?: number;
  seed?: number;
  includeShoulder?: boolean;
}

/**
 * Creates a faceted, displaced craggy ore boulder featuring carved mineral vein
 * seams and crystalline facets hugging the rock surface (Copper, Tin, Iron, Coal).
 */
export function createOreBoulder(opts: OreBoulderOptions): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const seed = opts.seed ?? 1.0;
  const rng = createSeededRng(seed * 17.3 + opts.type.length * 7.1);
  const group = new THREE.Group();
  group.userData.assetType = 'ore_boulder';
  group.userData.oreVein = opts.type;

  const rockGeo = createCragBoulderGeo(0.95 * scale, seed, 2, 0.84);
  const body = markShadow(new THREE.Mesh(rockGeo, opts.stoneMat));
  body.userData.occludable = true;
  body.scale.set(1.18, 0.96, 1.06);
  body.position.y = 0.42 * scale;
  group.add(body);

  if (opts.includeShoulder !== false) {
    const shGeo = createCragBoulderGeo(0.5 * scale, seed + 13.7, 1, 0.78);
    const shoulder = markShadow(new THREE.Mesh(shGeo, opts.stoneMat));
    shoulder.position.set(-0.56 * scale, 0.24 * scale, 0.44 * scale);
    shoulder.rotation.y = rng() * Math.PI;
    group.add(shoulder);
  }

  let veinMat = opts.veinMat;
  if (!veinMat) {
    const m = createOreVeinMaterial(opts.type);
    applyTwilightShader(m, { rimStrength: 0.56, shadowStrength: 0.32, celSpecular: 0.42 });
    veinMat = m;
  }

  // Carved diagonal mineral seam ribs embedded flush along the boulder faces
  const seamSpecs: Array<{ pos: [number, number, number]; rot: [number, number, number]; len: number; thick: number }> = [
    { pos: [0.36, 0.62, 0.56], rot: [0.35, 0.55, -0.45], len: 0.58, thick: 0.14 },
    { pos: [-0.32, 0.58, 0.62], rot: [-0.25, -0.48, 0.62], len: 0.48, thick: 0.13 },
    { pos: [0.06, 0.88, -0.18], rot: [1.18, 0.3, 0.4], len: 0.52, thick: 0.12 },
    { pos: [-0.52, 0.52, -0.34], rot: [0.45, 2.2, 0.3], len: 0.42, thick: 0.12 },
    { pos: [0.58, 0.46, -0.26], rot: [-0.3, -1.8, -0.5], len: 0.44, thick: 0.12 }
  ];

  for (let i = 0; i < seamSpecs.length; i++) {
    const s = seamSpecs[i];
    // Carved angular mineral ridge wedge + flanking crystal shard
    const ridgeGeo = new THREE.BoxGeometry(s.len * scale, s.thick * scale, s.thick * 1.15 * scale, 3, 1, 1);
    const rp = ridgeGeo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < rp.count; v++) {
      const vx = rp.getX(v);
      const t = Math.abs(vx) / Math.max(0.01, s.len * scale * 0.5);
      const pinch = Math.max(0.28, 1.0 - t * 0.72);
      rp.setY(v, rp.getY(v) * pinch);
      rp.setZ(v, rp.getZ(v) * pinch + Math.sin(vx * 12 + i) * 0.018 * scale);
    }
    ridgeGeo.computeVertexNormals();
    const seam = new THREE.Mesh(ridgeGeo, veinMat);
    seam.position.set(s.pos[0] * scale, s.pos[1] * scale, s.pos[2] * scale);
    seam.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
    seam.userData.isOreVein = true;
    group.add(seam);

    // Embedded faceted crystal node crowning the seam
    if (i < 3) {
      const facet = new THREE.Mesh(
        createCragBoulderGeo((0.15 + (i === 0 ? 0.04 : 0)) * scale, seed + i * 5.2, 0, 1.15),
        veinMat
      );
      facet.position.set(
        (s.pos[0] + (i === 0 ? 0.08 : -0.05)) * scale,
        (s.pos[1] + 0.06) * scale,
        (s.pos[2] + (i === 2 ? -0.04 : 0.06)) * scale
      );
      facet.rotation.set(rng(), rng(), rng());
      facet.userData.isOreVein = true;
      group.add(facet);
    }
  }

  return group;
}

export interface MedievalStreetlampOptions {
  ironMat: THREE.Material;
  woodMat?: THREE.Material;
  glowMat: THREE.Material;
  lightColor?: string;
  height?: number;
  armReach?: number;
  includePointLight?: boolean;
}

export interface MedievalStreetlampResult {
  group: THREE.Group;
  lanternOffset: THREE.Vector3;
}

/**
 * Builds a wrought-iron medieval streetlamp with a stepped cast-iron plinth,
 * tapered fluted shaft, S-scroll bracket arm, braced octagonal lantern cage,
 * peaked finial cap, and warm emissive amber core (no harsh spotlight cones).
 */
export function createMedievalStreetlamp(opts: MedievalStreetlampOptions): MedievalStreetlampResult {
  const height = opts.height ?? 2.08;
  const reach = opts.armReach ?? 0.42;
  const shaftMat = opts.woodMat ?? opts.ironMat;
  const group = new THREE.Group();
  group.userData.assetType = 'medieval_streetlamp';

  // Stepped cast-iron octagonal base plinth
  const basePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.2, 0.08),
    new THREE.Vector2(0.145, 0.16),
    new THREE.Vector2(0.155, 0.21),
    new THREE.Vector2(0.1, 0.28),
    new THREE.Vector2(0.082, 0.48),
    new THREE.Vector2(0.065, 0.52)
  ];
  group.add(markShadow(new THREE.Mesh(new THREE.LatheGeometry(basePts, 8), opts.ironMat)));

  // Tapered vertical shaft + ornamental iron collar rings
  const shaft = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.072, height - 0.36, 10), shaftMat)
  );
  shaft.position.y = 0.36 + (height - 0.36) * 0.5;
  group.add(shaft);

  for (const cy of [height * 0.42, height * 0.78, height]) {
    const collar = markShadow(new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.018, 6, 10), opts.ironMat));
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = cy;
    group.add(collar);
  }

  // Finial spike crowning the post
  const finial = markShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), opts.ironMat));
  finial.scale.set(0.7, 1.45, 0.7);
  finial.position.y = height + 0.12;
  group.add(finial);

  // Wrought-iron S-scroll bracket arm + lower supporting curl strut
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.48, 0),
    new THREE.Vector3(reach * 0.38, height - 0.34, 0),
    new THREE.Vector3(reach * 0.32, height - 0.06, 0),
    new THREE.Vector3(reach * 0.74, height + 0.04, 0),
    new THREE.Vector3(reach, height - 0.07, 0)
  ]);
  group.add(markShadow(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 18, 0.021, 7, false), opts.ironMat)));

  const braceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.62, 0),
    new THREE.Vector3(reach * 0.28, height - 0.44, 0),
    new THREE.Vector3(reach * 0.55, height - 0.18, 0)
  ]);
  group.add(markShadow(new THREE.Mesh(new THREE.TubeGeometry(braceCurve, 10, 0.015, 6, false), opts.ironMat)));

  // Hanging lantern cage at arm tip
  const lanternY = height - 0.31;
  const cageGroup = new THREE.Group();
  cageGroup.position.set(reach, lanternY, 0);

  // Suspension chain link
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 8), opts.ironMat);
  hook.position.y = 0.22;
  cageGroup.add(hook);

  // Peaked medieval iron roof cap & underside tray
  const capPts = [
    new THREE.Vector2(0.0, 0.24),
    new THREE.Vector2(0.05, 0.19),
    new THREE.Vector2(0.145, 0.12),
    new THREE.Vector2(0.21, 0.08),
    new THREE.Vector2(0.18, 0.07)
  ];
  const cap = markShadow(new THREE.Mesh(new THREE.LatheGeometry(capPts, 8), opts.ironMat));
  cap.position.y = 0.04;
  cageGroup.add(cap);

  const tray = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.06, 0.065, 8), opts.ironMat));
  tray.position.y = -0.15;
  cageGroup.add(tray);

  // 4 wrought-iron corner mullion ribs framing the warm glass core
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.01, 0.26, 5), opts.ironMat);
    rib.position.set(Math.cos(a) * 0.135, -0.02, Math.sin(a) * 0.135);
    rib.rotation.z = -Math.cos(a) * 0.12;
    rib.rotation.x = Math.sin(a) * 0.12;
    cageGroup.add(rib);
  }

  // Warm glowing amber lantern core
  const glassCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.088, 0.23, 8), opts.glowMat);
  glassCore.position.y = -0.02;
  cageGroup.add(glassCore);

  if (opts.includePointLight) {
    const pt = new THREE.PointLight(opts.lightColor ?? '#ffaa4a', 1.8, 9.5);
    pt.position.set(0, 0, 0);
    cageGroup.add(pt);
  }

  group.add(cageGroup);
  return {
    group,
    lanternOffset: new THREE.Vector3(reach, lanternY, 0)
  };
}

export interface SculptedFountainOptions {
  stoneMat: THREE.Material;
  darkStoneMat: THREE.Material;
  radius?: number;
  tiers?: 2 | 3;
}

export interface SculptedFountainResult {
  group: THREE.Group;
  basinWaterY: number;
  basinWaterDiameter: number;
  upperBowlY: number;
}

/**
 * Builds a sculpted multi-tier octagonal stone fountain with a stepped plinth,
 * carved corner buttress pilasters, rolled torus rim, recessed basin floor
 * (preventing animated water wave z-fighting), turned central pedestal, and
 * flared scalloped catch bowls.
 */
export function createSculptedFountain(opts: SculptedFountainOptions): SculptedFountainResult {
  const r = opts.radius ?? 2.15;
  const tiers = opts.tiers ?? 3;
  const s = r / 2.15;
  const group = new THREE.Group();
  group.userData.assetType = 'sculpted_fountain';

  // Wide chamfered octagonal plinth step + recessed basin floor
  const stepPlinth = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.12, 0.14 * s, 8), opts.darkStoneMat));
  stepPlinth.position.y = 0.07 * s;
  group.add(stepPlinth);

  const basinFloor = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.02, 0.28 * s, 8), opts.darkStoneMat));
  basinFloor.position.y = 0.22 * s;
  group.add(basinFloor);

  // Carved open-ended outer basin wall + rolled molding rim lip
  const rimWall = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.98, 0.34 * s, 8, 1, true), opts.stoneMat));
  rimWall.position.y = 0.45 * s;
  group.add(rimWall);

  const lip = markShadow(new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, 0.12 * s, 8, 8), opts.stoneMat));
  lip.rotation.x = Math.PI * 0.5;
  lip.rotation.z = Math.PI / 8;
  lip.position.y = 0.6 * s;
  group.add(lip);

  // 8 carved corner pilasters anchoring the octagonal rim
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pil = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.54 * s, 0.24 * s), opts.darkStoneMat));
    pil.position.set(Math.cos(ang) * r * 0.98, 0.35 * s, Math.sin(ang) * r * 0.98);
    pil.rotation.y = -ang;
    group.add(pil);
  }

  // Sculpted turned central pedestal column + mid-tier flared catch bowl
  const pedPts = [
    new THREE.Vector2(0.0, 0.28 * s),
    new THREE.Vector2(0.62 * s, 0.28 * s),
    new THREE.Vector2(0.56 * s, 0.48 * s),
    new THREE.Vector2(0.36 * s, 0.64 * s),
    new THREE.Vector2(0.32 * s, 1.02 * s),
    new THREE.Vector2(0.46 * s, 1.18 * s),
    new THREE.Vector2(0.34 * s, 1.28 * s),
    new THREE.Vector2(0.96 * s, 1.46 * s),
    new THREE.Vector2(1.0 * s, 1.56 * s),
    new THREE.Vector2(0.84 * s, 1.56 * s),
    new THREE.Vector2(0.36 * s, 1.38 * s),
    new THREE.Vector2(0.24 * s, 1.54 * s)
  ];
  group.add(markShadow(new THREE.Mesh(new THREE.LatheGeometry(pedPts, 12), opts.stoneMat)));

  // Lower decorative collar ring
  const collar = markShadow(new THREE.Mesh(new THREE.TorusGeometry(0.37 * s, 0.05 * s, 6, 12), opts.darkStoneMat));
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.88 * s;
  group.add(collar);

  let upperBowlY = 1.52 * s;
  if (tiers === 3) {
    // Upper tier finial basin & carved spout column
    const topPts = [
      new THREE.Vector2(0.0, 1.48 * s),
      new THREE.Vector2(0.22 * s, 1.48 * s),
      new THREE.Vector2(0.18 * s, 1.78 * s),
      new THREE.Vector2(0.52 * s, 1.98 * s),
      new THREE.Vector2(0.56 * s, 2.06 * s),
      new THREE.Vector2(0.44 * s, 2.06 * s),
      new THREE.Vector2(0.16 * s, 1.9 * s),
      new THREE.Vector2(0.1 * s, 2.18 * s),
      new THREE.Vector2(0.0, 2.28 * s)
    ];
    group.add(markShadow(new THREE.Mesh(new THREE.LatheGeometry(topPts, 10), opts.darkStoneMat)));
    upperBowlY = 2.02 * s;
  }

  return {
    group,
    basinWaterY: 0.5 * s,
    basinWaterDiameter: r * 1.78,
    upperBowlY
  };
}

export interface BarrelOptions {
  woodMat: THREE.Material;
  ironMat: THREE.Material;
  scale?: number;
}

/**
 * Builds a coopered iron-banded oak barrel with a bulged stave LatheGeometry,
 * recessed top/bottom heads, and 4 fitted wrought-iron hoop bands.
 */
export function createIronBandedBarrel(opts: BarrelOptions): THREE.Group {
  const s = opts.scale ?? 1.0;
  const group = new THREE.Group();
  group.userData.assetType = 'iron_banded_barrel';

  const barrelPts = [
    new THREE.Vector2(0.0, 0.03 * s),
    new THREE.Vector2(0.21 * s, 0.03 * s),
    new THREE.Vector2(0.235 * s, 0.0),
    new THREE.Vector2(0.245 * s, 0.08 * s),
    new THREE.Vector2(0.295 * s, 0.24 * s),
    new THREE.Vector2(0.312 * s, 0.36 * s),
    new THREE.Vector2(0.295 * s, 0.48 * s),
    new THREE.Vector2(0.245 * s, 0.64 * s),
    new THREE.Vector2(0.235 * s, 0.72 * s),
    new THREE.Vector2(0.21 * s, 0.69 * s),
    new THREE.Vector2(0.0, 0.69 * s)
  ];
  group.add(markShadow(new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 14), opts.woodMat)));

  // 4 fitted wrought-iron hoop bands hugging the stave bulge
  const hoops: Array<[number, number]> = [
    [0.09 * s, 0.248 * s],
    [0.24 * s, 0.298 * s],
    [0.48 * s, 0.298 * s],
    [0.63 * s, 0.248 * s]
  ];
  for (const [hy, hr] of hoops) {
    const hoop = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(hr + 0.008 * s, hr + 0.008 * s, 0.042 * s, 14, 1, true), opts.ironMat));
    hoop.position.y = hy;
    group.add(hoop);
  }

  // Tiny cork bung plug on the top lid
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.022 * s, 0.025 * s, 6), opts.ironMat);
  bung.position.set(0.08 * s, 0.7 * s, 0.05 * s);
  group.add(bung);

  return group;
}

export interface CrateOptions {
  woodMat: THREE.Material;
  ironMat: THREE.Material;
  scale?: number;
}

/**
 * Builds an iron-banded wooden medieval crate with recessed side panels,
 * outer timber frame rails, diagonal cross-braces, and wrought-iron corner straps.
 */
export function createIronBandedCrate(opts: CrateOptions): THREE.Group {
  const s = opts.scale ?? 1.0;
  const size = 0.68 * s;
  const half = size * 0.5;
  const rail = 0.075 * s;
  const group = new THREE.Group();
  group.userData.assetType = 'iron_banded_crate';

  // Slightly recessed solid plank core
  const core = markShadow(new THREE.Mesh(new THREE.BoxGeometry(size - rail * 0.5, size - rail * 0.5, size - rail * 0.5), opts.woodMat));
  core.position.y = half;
  group.add(core);

  // 4 vertical corner timber posts + wrought-iron corner cap bands
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rail, size, rail), opts.woodMat));
      post.position.set(sx * (half - rail * 0.35), half, sz * (half - rail * 0.35));
      group.add(post);

      for (const cy of [rail * 0.55, size - rail * 0.55]) {
        const bracket = markShadow(new THREE.Mesh(new THREE.BoxGeometry(rail * 1.18, rail * 0.7, rail * 1.18), opts.ironMat));
        bracket.position.set(sx * (half - rail * 0.32), cy, sz * (half - rail * 0.32));
        group.add(bracket);
      }
    }
  }

  // Top & bottom iron strapping bands wrapping horizontally around the crate
  for (const by of [rail * 0.55, size - rail * 0.55]) {
    const strap = markShadow(new THREE.Mesh(new THREE.BoxGeometry(size + 0.015 * s, rail * 0.42, size + 0.015 * s), opts.ironMat));
    strap.position.y = by;
    group.add(strap);
  }

  // Diagonal cross-braces on all 4 vertical faces
  const diagLen = Math.hypot(size - rail * 1.6, size - rail * 1.6);
  for (let i = 0; i < 4; i++) {
    const brace = markShadow(new THREE.Mesh(new THREE.BoxGeometry(diagLen, rail * 0.78, 0.03 * s), opts.woodMat));
    const faceOff = half - 0.008 * s;
    const ang = i * Math.PI * 0.5;
    brace.position.set(Math.sin(ang) * faceOff, half, Math.cos(ang) * faceOff);
    brace.rotation.y = ang;
    brace.rotation.z = i % 2 === 0 ? Math.PI * 0.25 : -Math.PI * 0.25;
    group.add(brace);
  }

  return group;
}

/**
 * Builds a grounded multi-crate iron-banded stack for harbor docks & markets.
 */
export function createIronBandedCrateStack(
  woodMat: THREE.Material,
  ironMat: THREE.Material,
  count = 2
): THREE.Group {
  const grp = new THREE.Group();
  grp.userData.assetType = 'iron_banded_crate_stack';
  let placed = 0;
  for (let dy = 0; dy < count && placed < 4; dy++) {
    for (let dx = 0; dx < 2 && placed < 4; dx++) {
      const crate = createIronBandedCrate({ woodMat, ironMat, scale: 0.92 });
      crate.position.set((dx - 0.5) * 0.68, dy * 0.625, (placed % 2 === 0 ? 0.03 : -0.03));
      crate.rotation.y = (dx - 0.5) * 0.14 + dy * 0.22;
      grp.add(crate);
      placed++;
    }
  }
  return grp;
}

/**
 * Builds a wrought-iron lighthouse lantern room crown with mullion ribs and
 * soft warm amber emissive Fresnel glow (replaces harsh straight spotlight cones).
 */
export function createLighthouseLanternCrown(
  ironMat: THREE.Material,
  glassMat: THREE.Material,
  radius = 0.96,
  height = 1.65
): THREE.Group {
  const grp = new THREE.Group();
  grp.userData.assetType = 'lighthouse_lantern_crown';

  // Warm glowing amber lens core
  const core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, height, 14), glassMat);
  grp.add(core);

  // Brass/iron upper & lower gallery rings + 8 wrought-iron vertical mullions
  for (const ry of [-height * 0.48, 0, height * 0.48]) {
    const ring = markShadow(new THREE.Mesh(new THREE.TorusGeometry(radius * 1.0, 0.055, 6, 16), ironMat));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    grp.add(ring);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mullion = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, height + 0.08, 6), ironMat));
    mullion.position.set(Math.cos(a) * radius * 0.99, 0, Math.sin(a) * radius * 0.99);
    grp.add(mullion);
  }

  return grp;
}
