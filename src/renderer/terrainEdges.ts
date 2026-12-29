import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Reusable terrain-edge blending for the Eldoria world.
 *
 * Hard-edged overlay meshes (cobblestone roads, plaza pads, wooden boardwalks,
 * dirt paths) currently end in crisp rectangle/circle borders against the
 * sculpted terrain. This module softens those transitions in a batched, GPU
 * friendly way:
 *
 * - One merged "feather" mesh per finalized world. Each patch contributes a
 *   ring that slopes from the overlay top down to the terrain, with vertex
 *   colors blended overlay -> terrain and a noise-perturbed alpha falloff.
 * - The feather material is a single MeshStandardMaterial (transparent,
 *   alphaTest 0.01, depthWrite:false, polygonOffset) so every patch stays to
 *   one draw call and antialiased feather edges cannot produce a black fringe.
 * - Terrain vertex colors are splatted toward each overlay in the feathered
 *   band, giving a hand-painted color bleed under the alpha skirt.
 * - Grass tufts and pebbles along patch borders are instanced (two draw calls
 *   total for all scatter), keeping mobile/tablet/desktop draw calls flat.
 *
 * The helper is deliberately independent of SceneShell: pass any terrain
 * geometry plus a color sampler/height function and register patches.
 */

export type TerrainSurfaceKind = 'cobble' | 'dirt' | 'wood' | 'sand';

export interface TerrainEdgePatch {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Top surface Y of the overlay mesh (not its center). */
  y: number;
  kind: TerrainSurfaceKind;
  /** Representative opaque color of the overlay (matches its material color). */
  overlayColor: THREE.ColorRepresentation;
  /** Use a circular patch instead of a rectangle. */
  isDisc?: boolean;
  centerX?: number;
  centerZ?: number;
  radius?: number;
  /** Feather width in world units. Defaults to the blender default. */
  feather?: number;
  /** Override the instance budget for grass tufts on this patch. */
  scatterTufts?: number;
  /** Override the instance budget for pebbles on this patch. */
  scatterPebbles?: number;
  /** Set false to skip this patch when splatting vertex colors. */
  splat?: boolean;
  /**
   * For elevated decks/boardwalks, keep the feather band at the overlay top
   * instead of sloping down to the terrain. The band then reads as a continuation
   * of the deck rather than a floating ground-colored ring.
   */
  skirtAtOverlayTop?: boolean;
}

export interface TerrainEdgeOptions {
  featherWidth?: number;
  /** World-unit alpha-edge perturbation from the noise mask (0 disables). */
  noiseAmount?: number;
  /** World-space scale of the noise mask. */
  noiseScale?: number;
  /** Max blend of overlay color into terrain vertices near a patch. */
  splatStrength?: number;
  /** Splat falloff as a multiple of the patch feather width. */
  splatFalloff?: number;
  /**
   * Filter terrain samples used for the vertex splat and scatter. Return false
   * for water/bed cells so overlays do not tint oceans, rivers, or pond beds.
   */
  surfaceFilter?: (x: number, z: number, y: number) => boolean;
  /** Master scatter switch. */
  scatter?: boolean;
  scatterTufts?: number;
  scatterPebbles?: number;
  tuftScale?: [number, number];
  pebbleScale?: [number, number];
}

export interface TerrainSurfaceSource {
  geometry: THREE.BufferGeometry;
  /** Bilinear terrain color sampler in world XZ (receives a reusable target). */
  sampleColor: (x: number, z: number, out: THREE.Color) => THREE.Color;
  /** Terrain height sampler in world XZ. */
  getHeight: (x: number, z: number) => number;
}

export interface TerrainEdgeEffects {
  featherMesh: THREE.Mesh | null;
  tuftMesh: THREE.InstancedMesh | null;
  pebbleMesh: THREE.InstancedMesh | null;
  patchCount: number;
  /** Additional draw calls added by finalize (feather + tufts + pebbles). */
  drawCallsAdded: number;
}

interface ResolvedPatch {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  kind: TerrainSurfaceKind;
  overlayColor: THREE.Color;
  isDisc: boolean;
  centerX: number;
  centerZ: number;
  radius: number;
  feather: number;
  scatterTufts: number;
  scatterPebbles: number;
  splat: boolean;
  skirtAtOverlayTop: boolean;
}

interface ResolvedOptions {
  featherWidth: number;
  noiseAmount: number;
  noiseScale: number;
  splatStrength: number;
  splatFalloff: number;
  surfaceFilter: (x: number, z: number, y: number) => boolean;
  scatter: boolean;
  scatterTufts: number;
  scatterPebbles: number;
  tuftScale: [number, number];
  pebbleScale: [number, number];
}

const DEFAULT_SCATTER_TUFTS = 780;
const DEFAULT_SCATTER_PEBBLES = 440;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash2i(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Small deterministic value noise used for the CPU-side vertex splat. */
function valueNoise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2i(xi, yi);
  const b = hash2i(xi + 1, yi);
  const c = hash2i(xi, yi + 1);
  const d = hash2i(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Coarse value-noise texture used by the shader to perturb feather edges. */
function createEdgeNoiseTexture(): THREE.DataTexture {
  const size = 128;
  const gridSize = 32;
  const grid = new Float32Array(gridSize * gridSize);
  let seed = 0x9e3779b9;
  const rand = mulberry32(seed);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * gridSize;
      const gy = (y / size) * gridSize;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const x1 = Math.min(gridSize - 1, x0 + 1);
      const y1 = Math.min(gridSize - 1, y0 + 1);
      const tx = smoothstep01(gx - x0);
      const ty = smoothstep01(gy - y0);
      const a = grid[y0 * gridSize + x0];
      const b = grid[y0 * gridSize + x1];
      const c = grid[y1 * gridSize + x0];
      const d = grid[y1 * gridSize + x1];
      const value = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      const byte = Math.round(clamp01(value) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function smoothstep01(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/**
 * Bilinear sample of a terrain grid's color attribute in world XZ.
 *
 * BufferAttribute.getX/getY/getZ take a *vertex* index, not a flat component
 * index. Scaling the row/column index by the color itemSize (3) reads the wrong
 * components (usually NaN), which makes feathered edge bands render as black
 * rings/rectangles instead of blending into the terrain.
 */
export function sampleTerrainColorGrid(
  position: THREE.BufferAttribute,
  color: THREE.BufferAttribute,
  x: number,
  z: number,
  out: THREE.Color,
  box: THREE.Box3 = new THREE.Box3().setFromBufferAttribute(position)
): THREE.Color {
  if (!position || !color) return out.setHex(0x648249);

  const segments = Math.round(Math.sqrt(position.count)) - 1;
  if (segments <= 0) return out.setRGB(color.getX(0), color.getY(0), color.getZ(0));

  const cellX = (box.max.x - box.min.x) / segments;
  const cellZ = (box.max.z - box.min.z) / segments;
  if (!(cellX > 0) || !(cellZ > 0)) return out.setRGB(color.getX(0), color.getY(0), color.getZ(0));

  const fx = (x - box.min.x) / cellX;
  // PlaneGeometry rows run along +Z after rotateX(-PI/2), so row j maps to
  // z = minZ + j * cellZ.
  const jz = (z - box.min.z) / cellZ;
  const ix = Math.min(segments - 1, Math.max(0, Math.floor(fx)));
  const iz = Math.min(segments - 1, Math.max(0, Math.floor(jz)));
  const tx = Math.min(1, Math.max(0, fx - ix));
  const tz = Math.min(1, Math.max(0, jz - iz));

  const get = (i: number, j: number): [number, number, number] => {
    // Vertex index into the color attribute (itemSize is 3).
    const idx = j * (segments + 1) + i;
    return [color.getX(idx), color.getY(idx), color.getZ(idx)];
  };
  const x0 = Math.min(segments, ix + 1);
  const z1 = Math.min(segments, iz + 1);
  const c00 = get(ix, iz);
  const c10 = get(x0, iz);
  const c01 = get(ix, z1);
  const c11 = get(x0, z1);

  return out.setRGB(
    THREE.MathUtils.lerp(THREE.MathUtils.lerp(c00[0], c10[0], tx), THREE.MathUtils.lerp(c01[0], c11[0], tx), tz),
    THREE.MathUtils.lerp(THREE.MathUtils.lerp(c00[1], c10[1], tx), THREE.MathUtils.lerp(c01[1], c11[1], tx), tz),
    THREE.MathUtils.lerp(THREE.MathUtils.lerp(c00[2], c10[2], tx), THREE.MathUtils.lerp(c01[2], c11[2], tx), tz)
  );
}

function patchOutside(patch: ResolvedPatch, x: number, z: number): number {
  if (patch.isDisc) {
    return Math.hypot(x - patch.centerX, z - patch.centerZ) - patch.radius;
  }
  return Math.max(patch.minX - x, x - patch.maxX, patch.minZ - z, z - patch.maxZ);
}

function pointInPatch(patch: ResolvedPatch, x: number, z: number, margin = 0): boolean {
  if (patch.isDisc) {
    return Math.hypot(x - patch.centerX, z - patch.centerZ) < patch.radius + margin;
  }
  return (
    x > patch.minX - margin &&
    x < patch.maxX + margin &&
    z > patch.minZ - margin &&
    z < patch.maxZ + margin
  );
}

function buildPatchGeometry(
  patch: ResolvedPatch,
  terrain: TerrainSurfaceSource,
  outerY: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const rects: number[] = [];
  const centers: number[] = [];
  const radii: number[] = [];
  const modes: number[] = [];
  const feathers: number[] = [];
  const indices: number[] = [];

  const innerY = patch.skirtAtOverlayTop
    ? patch.y - 0.01
    : Math.max(patch.y - 0.01, outerY);
  const tmpColor = new THREE.Color();
  const pushVertex = (x: number, z: number, isInner: boolean): void => {
    const color = isInner ? patch.overlayColor : terrain.sampleColor(x, z, tmpColor);
    positions.push(x, isInner ? innerY : outerY, z);
    colors.push(color.r, color.g, color.b);
    rects.push(patch.minX, patch.maxX, patch.minZ, patch.maxZ);
    centers.push(patch.isDisc ? patch.centerX : 0, patch.isDisc ? patch.centerZ : 0);
    radii.push(patch.isDisc ? patch.radius : 0);
    modes.push(patch.isDisc ? 1 : 0);
    feathers.push(patch.feather);
  };

  if (patch.isDisc) {
    const innerRadius = Math.max(0.01, patch.radius - 0.02);
    const geo = new THREE.RingGeometry(innerRadius, patch.radius + patch.feather, 48, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(patch.centerX, 0, patch.centerZ);
    const pos = geo.attributes.position;
    const index = geo.index;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const distance = Math.hypot(x - patch.centerX, z - patch.centerZ);
      pushVertex(x, z, distance < patch.radius - 0.005);
    }
    if (index) for (let i = 0; i < index.count; i++) indices.push(index.getX(i));
  } else {
    const eps = 0.02;
    const hMinX = patch.minX + eps;
    const hMaxX = patch.maxX - eps;
    const hMinZ = patch.minZ + eps;
    const hMaxZ = patch.maxZ - eps;

    // ShapeGeometry is built in XY and mapped to XZ with z = -y after
    // rotateX(-PI/2), so shapeY = -worldZ. The hole is inset by eps and sits
    // under the opaque overlay; the outer ring is the feathered band.
    const shape = new THREE.Shape();
    shape.moveTo(patch.minX, -(patch.maxZ + patch.feather));
    shape.lineTo(patch.maxX, -(patch.maxZ + patch.feather));
    shape.lineTo(patch.maxX, -(patch.minZ - patch.feather));
    shape.lineTo(patch.minX, -(patch.minZ - patch.feather));
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(hMinX, -hMinZ);
    hole.lineTo(hMaxX, -hMinZ);
    hole.lineTo(hMaxX, -hMaxZ);
    hole.lineTo(hMinX, -hMaxZ);
    hole.closePath();
    shape.holes.push(hole);

    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const index = geo.index;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const isInner =
        x > hMinX - 0.001 && x < hMaxX + 0.001 && z > hMinZ - 0.001 && z < hMaxZ + 0.001;
      pushVertex(x, z, isInner);
    }
    if (index) for (let i = 0; i < index.count; i++) indices.push(index.getX(i));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('edgeRect', new THREE.Float32BufferAttribute(rects, 4));
  geo.setAttribute('edgeCenter', new THREE.Float32BufferAttribute(centers, 2));
  geo.setAttribute('edgeRadius', new THREE.Float32BufferAttribute(radii, 1));
  geo.setAttribute('edgeMode', new THREE.Float32BufferAttribute(modes, 1));
  geo.setAttribute('edgeFeather', new THREE.Float32BufferAttribute(feathers, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createEdgeMaterial(
  noiseTexture: THREE.Texture,
  noiseScale: number,
  noiseAmount: number
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
    transparent: true,
    // Alpha-test the feathered edge so the outermost fragments do not leave a
    // dark/black anti-aliased fringe where the alpha fades to zero.
    alphaTest: 0.01,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.FrontSide
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEdgeNoise = { value: noiseTexture };
    shader.uniforms.uEdgeNoiseScale = { value: noiseScale };
    shader.uniforms.uEdgeNoiseAmount = { value: noiseAmount };

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
        attribute vec4 edgeRect;
        attribute vec2 edgeCenter;
        attribute float edgeRadius;
        attribute float edgeMode;
        attribute float edgeFeather;
        varying vec2 vEdgeXZ;
        varying vec4 vEdgeRect;
        varying vec2 vEdgeCenter;
        varying float vEdgeRadius;
        varying float vEdgeMode;
        varying float vEdgeFeather;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
        vec4 edgeWorld = modelMatrix * vec4(position, 1.0);
        vEdgeXZ = edgeWorld.xz;
        vEdgeRect = edgeRect;
        vEdgeCenter = edgeCenter;
        vEdgeRadius = edgeRadius;
        vEdgeMode = edgeMode;
        vEdgeFeather = edgeFeather;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
        uniform sampler2D uEdgeNoise;
        uniform float uEdgeNoiseScale;
        uniform float uEdgeNoiseAmount;
        varying vec2 vEdgeXZ;
        varying vec4 vEdgeRect;
        varying vec2 vEdgeCenter;
        varying float vEdgeRadius;
        varying float vEdgeMode;
        varying float vEdgeFeather;

        float terrainEdgeAlpha(vec2 edgeXZ, vec4 edgeRect, vec2 edgeCenter, float edgeRadius, float edgeMode, float edgeFeather) {
          float outside = edgeMode < 0.5
            ? max(max(edgeRect.x - edgeXZ.x, edgeXZ.x - edgeRect.y), max(edgeRect.z - edgeXZ.y, edgeXZ.y - edgeRect.w))
            : length(edgeXZ - edgeCenter) - edgeRadius;
          float noise = texture2D(uEdgeNoise, edgeXZ * uEdgeNoiseScale).r;
          outside += (noise - 0.5) * uEdgeNoiseAmount;
          return 1.0 - smoothstep(0.0, max(edgeFeather, 0.001), outside);
        }`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
      `float edgeAlpha = terrainEdgeAlpha(
        vEdgeXZ,
        vEdgeRect,
        vEdgeCenter,
        vEdgeRadius,
        vEdgeMode,
        vEdgeFeather
      );
      // Mirror the feathered alpha into alphaTest so the outermost fragments
      // are discarded instead of being blended with an undefined/black color.
      if (edgeAlpha < alphaTest) discard;
      gl_FragColor = vec4( outgoingLight, diffuseColor.a * edgeAlpha );`
    );
  };
  material.customProgramCacheKey = () => `terrain-edge-blend-v1-${noiseScale}-${noiseAmount}`;

  return material;
}

function splatTerrainColors(
  terrain: TerrainSurfaceSource,
  patches: ResolvedPatch[],
  options: ResolvedOptions
): void {
  const geometry = terrain.geometry;
  const position = geometry.attributes.position;
  const color = geometry.attributes.color as THREE.BufferAttribute | undefined;
  if (!position || !color) return;

  const data = color.array as Float32Array;
  const tint = new THREE.Color();
  const noiseAmount = options.noiseAmount * 1.6;

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = terrain.getHeight(x, z);
    if (options.surfaceFilter && !options.surfaceFilter(x, z, y)) continue;

    let best: ResolvedPatch | null = null;
    let bestWeight = 0;
    for (const patch of patches) {
      if (!patch.splat) continue;
      const outside = patchOutside(patch, x, z);
      const falloff = Math.max(0.1, patch.feather * options.splatFalloff);
      const noise = (valueNoise2(x * 0.22 + 11.3, z * 0.22 + 7.7) - 0.5) * noiseAmount;
      const weight = 1 - smoothstep(0, falloff, outside + noise);
      if (weight > bestWeight) {
        bestWeight = weight;
        best = patch;
      }
    }

    if (!best || bestWeight <= 0) continue;
    tint.setRGB(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    tint.lerp(best.overlayColor, Math.min(1, bestWeight * options.splatStrength));
    data[i * 3] = tint.r;
    data[i * 3 + 1] = tint.g;
    data[i * 3 + 2] = tint.b;
  }

  color.needsUpdate = true;
}

function createTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const cBase = new THREE.Color('#2f4d24');
  const cMid = new THREE.Color('#5d8a3c');
  const cTip = new THREE.Color('#9dba63');

  const push = (x: number, y: number, z: number, color: THREE.Color): void => {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  };

  const blades: Array<[number, number, number, number, number]> = [
    [0, 0, 0.5, 0.03, 0.05],
    [-0.07, 0.02, 0.38, -0.12, 0.07],
    [0.07, -0.02, 0.4, 0.12, -0.04],
    [-0.03, -0.06, 0.32, -0.06, -0.1],
    [0.05, 0.06, 0.34, 0.08, 0.1]
  ];

  for (const [bx, bz, bh, tx, tz] of blades) {
    const mx = (bx + tx) * 0.45;
    const mz = (bz + tz) * 0.45;
    const my = bh * 0.55;
    const hw = 0.028;
    const mh = 0.016;
    push(bx - hw, 0, bz, cBase);
    push(bx + hw, 0, bz, cBase);
    push(mx + mh, my, mz, cMid);
    push(bx - hw, 0, bz, cBase);
    push(mx + mh, my, mz, cMid);
    push(mx - mh, my, mz, cMid);
    push(mx - mh, my, mz, cMid);
    push(mx + mh, my, mz, cMid);
    push(tx, bh, tz, cTip);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

interface ScatterResult {
  tuftMesh: THREE.InstancedMesh;
  pebbleMesh: THREE.InstancedMesh;
}

function buildScatter(
  patches: ResolvedPatch[],
  options: ResolvedOptions,
  terrain: TerrainSurfaceSource,
  scene: THREE.Scene
): ScatterResult {
  const tuftCapacity = Math.max(1, options.scatterTufts);
  const pebbleCapacity = Math.max(1, options.scatterPebbles);
  const tuftGeo = createTuftGeometry();
  const pebbleGeo = new THREE.IcosahedronGeometry(0.5, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    flatShading: true
  });
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCapacity);
  const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCapacity);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const rand = mulberry32(0x5eed1234);
  const tuftPalette = ['#ffffff', '#e6f2d2', '#d8e8c0', '#f2f0d4', '#cfe0b0'];
  const pebblePalette = ['#8d8375', '#6f675c', '#a09686', '#7b6f5e'];

  let tuftCount = 0;
  let pebbleCount = 0;
  let activePatch: ResolvedPatch | null = null;

  const onOtherPavedSurface = (x: number, z: number): boolean =>
    activePatch !== null && patches.some((p) => p !== activePatch && pointInPatch(p, x, z, 0.05));

  const place = (x: number, z: number): void => {
    if (onOtherPavedSurface(x, z)) return;
    const y = terrain.getHeight(x, z);
    if (y <= -0.08) return;
    if (options.surfaceFilter && !options.surfaceFilter(x, z, y)) return;

    if (tuftCount < tuftCapacity) {
      const scale =
        options.tuftScale[0] + rand() * (options.tuftScale[1] - options.tuftScale[0]);
      dummy.position.set(x, y + 0.015, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      tuftMesh.setMatrixAt(tuftCount, dummy.matrix);
      tint.set(tuftPalette[Math.floor(rand() * tuftPalette.length)]);
      tuftMesh.setColorAt(tuftCount, tint);
      tuftCount++;
    }

    if (pebbleCount < pebbleCapacity) {
      const scale =
        options.pebbleScale[0] + rand() * (options.pebbleScale[1] - options.pebbleScale[0]);
      dummy.position.set(
        x + (rand() - 0.5) * 0.22,
        y + scale * 0.35,
        z + (rand() - 0.5) * 0.22
      );
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(
        scale * (0.8 + rand() * 0.5),
        scale * (0.55 + rand() * 0.35),
        scale * (0.8 + rand() * 0.5)
      );
      dummy.updateMatrix();
      pebbleMesh.setMatrixAt(pebbleCount, dummy.matrix);
      tint.set(pebblePalette[Math.floor(rand() * pebblePalette.length)]);
      pebbleMesh.setColorAt(pebbleCount, tint);
      pebbleCount++;
    }
  };

  for (const patch of patches) {
    if (tuftCount >= tuftCapacity && pebbleCount >= pebbleCapacity) break;
    activePatch = patch;
    const perimeter = patch.isDisc
      ? Math.PI * 2 * patch.radius
      : 2 * (patch.maxX - patch.minX + patch.maxZ - patch.minZ);
    const tufts = Math.min(
      patch.scatterTufts ?? Math.max(3, Math.round(perimeter * 0.75)),
      tuftCapacity - tuftCount
    );
    const pebbles = Math.min(
      patch.scatterPebbles ?? Math.max(1, Math.round(perimeter * 0.28)),
      pebbleCapacity - pebbleCount
    );
    if (tufts <= 0 && pebbles <= 0) continue;

    const spread = Math.min(1.6, patch.feather * 0.8);
    const points: Array<[number, number]> = [];

    if (patch.isDisc) {
      const count = Math.max(tufts, pebbles) * 2;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rand() * 0.2;
        const radius = patch.radius + 0.12 + rand() * spread;
        points.push([patch.centerX + Math.cos(angle) * radius, patch.centerZ + Math.sin(angle) * radius]);
      }
    } else {
      const step = 0.55;
      const addEdge = (x1: number, z1: number, x2: number, z2: number, nx: number, nz: number): void => {
        const length = Math.hypot(x2 - x1, z2 - z1);
        const segments = Math.max(1, Math.round(length / step));
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const bx = x1 + (x2 - x1) * t + (rand() - 0.5) * 0.2;
          const bz = z1 + (z2 - z1) * t + (rand() - 0.5) * 0.2;
          const offset = 0.2 + rand() * spread;
          points.push([bx + nx * offset, bz + nz * offset]);
        }
      };
      addEdge(patch.minX, patch.minZ, patch.maxX, patch.minZ, 0, -1);
      addEdge(patch.maxX, patch.minZ, patch.maxX, patch.maxZ, 1, 0);
      addEdge(patch.maxX, patch.maxZ, patch.minX, patch.maxZ, 0, 1);
      addEdge(patch.minX, patch.maxZ, patch.minX, patch.minZ, -1, 0);
    }

    for (const [x, z] of points) {
      if (tuftCount >= tuftCapacity && pebbleCount >= pebbleCapacity) break;
      place(x, z);
    }
  }

  tuftMesh.count = tuftCount;
  pebbleMesh.count = pebbleCount;
  tuftMesh.instanceMatrix.needsUpdate = true;
  pebbleMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
  tuftMesh.computeBoundingSphere();
  pebbleMesh.computeBoundingSphere();
  tuftMesh.receiveShadow = true;
  pebbleMesh.receiveShadow = true;
  scene.add(tuftMesh, pebbleMesh);

  return { tuftMesh, pebbleMesh };
}

/**
 * Collects overlay patches and builds the merged feather mesh, terrain vertex
 * splat, and instanced edge scatter in a single finalize pass.
 */
export class TerrainEdgeBlender {
  private readonly patches: ResolvedPatch[] = [];
  private readonly options: ResolvedOptions;
  private readonly noiseTexture: THREE.DataTexture;
  private finalized = false;

  constructor(options: TerrainEdgeOptions = {}) {
    this.options = {
      featherWidth: options.featherWidth ?? 1.9,
      noiseAmount: options.noiseAmount ?? 1.15,
      noiseScale: options.noiseScale ?? 0.3,
      splatStrength: options.splatStrength ?? 0.62,
      splatFalloff: options.splatFalloff ?? 1.85,
      surfaceFilter: options.surfaceFilter ?? (() => true),
      scatter: options.scatter ?? true,
      scatterTufts: options.scatterTufts ?? DEFAULT_SCATTER_TUFTS,
      scatterPebbles: options.scatterPebbles ?? DEFAULT_SCATTER_PEBBLES,
      tuftScale: options.tuftScale ?? [0.55, 1.15],
      pebbleScale: options.pebbleScale ?? [0.07, 0.2]
    };
    this.noiseTexture = createEdgeNoiseTexture();
  }

  addPatch(patch: TerrainEdgePatch): void {
    if (this.finalized) {
      throw new Error('TerrainEdgeBlender.addPatch called after finalize()');
    }
    const isDisc = Boolean(patch.isDisc);
    const minX = isDisc ? patch.centerX! - patch.radius! : patch.minX;
    const maxX = isDisc ? patch.centerX! + patch.radius! : patch.maxX;
    const minZ = isDisc ? patch.centerZ! - patch.radius! : patch.minZ;
    const maxZ = isDisc ? patch.centerZ! + patch.radius! : patch.maxZ;
    const feather = patch.feather ?? this.options.featherWidth;
    const scatterTufts = patch.scatterTufts ?? Math.max(3, Math.round(perimeterOf(minX, maxX, minZ, maxZ) * 0.75));
    const scatterPebbles = patch.scatterPebbles ?? Math.max(1, Math.round(perimeterOf(minX, maxX, minZ, maxZ) * 0.28));

    this.patches.push({
      id: patch.id,
      minX,
      maxX,
      minZ,
      maxZ,
      y: patch.y,
      kind: patch.kind,
      overlayColor: new THREE.Color(patch.overlayColor),
      isDisc,
      centerX: patch.isDisc ? patch.centerX! : (minX + maxX) * 0.5,
      centerZ: patch.isDisc ? patch.centerZ! : (minZ + maxZ) * 0.5,
      radius: patch.isDisc ? patch.radius! : 0,
      feather,
      scatterTufts,
      scatterPebbles,
      splat: patch.splat ?? true,
      skirtAtOverlayTop: Boolean(patch.skirtAtOverlayTop)
    });
  }

  finalize(
    scene: THREE.Scene,
    terrain: TerrainSurfaceSource
  ): TerrainEdgeEffects {
    if (this.finalized) {
      throw new Error('TerrainEdgeBlender.finalize() called twice');
    }
    this.finalized = true;

    let featherMesh: THREE.Mesh | null = null;
    let tuftMesh: THREE.InstancedMesh | null = null;
    let pebbleMesh: THREE.InstancedMesh | null = null;

    if (this.patches.length > 0) {
      const geometries = this.patches.map((patch) => {
        const outerY = patch.skirtAtOverlayTop
          ? patch.y - 0.01
          : terrain.getHeight((patch.minX + patch.maxX) * 0.5, (patch.minZ + patch.maxZ) * 0.5) + 0.006;
        return buildPatchGeometry(patch, terrain, outerY);
      });

      const merged = mergeGeometries(geometries, false);
      if (!merged) throw new Error('Failed to merge terrain edge feather geometries');
      merged.computeBoundingSphere();
      geometries.forEach((geometry) => geometry.dispose());

      const material = createEdgeMaterial(
        this.noiseTexture,
        this.options.noiseScale,
        this.options.noiseAmount
      );
      featherMesh = new THREE.Mesh(merged, material);
      featherMesh.name = 'terrain-edge-feather';
      featherMesh.renderOrder = 1;
      featherMesh.receiveShadow = true;
      scene.add(featherMesh);
    }

    splatTerrainColors(terrain, this.patches, this.options);

    if (this.options.scatter && this.patches.length > 0) {
      const scatter = buildScatter(this.patches, this.options, terrain, scene);
      tuftMesh = scatter.tuftMesh;
      pebbleMesh = scatter.pebbleMesh;
    }

    return {
      featherMesh,
      tuftMesh,
      pebbleMesh,
      patchCount: this.patches.length,
      drawCallsAdded: (featherMesh ? 1 : 0) + (tuftMesh ? 1 : 0) + (pebbleMesh ? 1 : 0)
    };
  }
}

function perimeterOf(minX: number, maxX: number, minZ: number, maxZ: number): number {
  return 2 * (maxX - minX + maxZ - minZ);
}