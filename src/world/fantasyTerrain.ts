import * as THREE from 'three';
import { ItemDef } from '../engine/types';
import { applyShadowRecursive } from '../renderer/ActorModels';
import { applyTwilightShader } from '../renderer/TwilightShader';
import type { ProceduralTextureLibrary, TextureSet } from '../renderer/ProceduralTextures';

export type GearTierKey = 'bronze' | 'iron' | 'steel' | 'mithril' | 'adamant' | 'rune';

export interface GearTierPalette {
  key: GearTierKey;
  rank: number;
  /** Primary blade/plate hex (kept synchronized with equipment_mesh_sync tests). */
  metal: string;
  /** Recessed fuller / under-plate / dark shadow metal hex. */
  dark: string;
  /** Gold/trim fitting hex (kept '#e8bc52' on standard fittings for consistent heraldry). */
  trim: string;
  /** Plume / heraldic cloth / secondary accent hex. */
  accent: string;
  /** Pommel/crest/inlay gem hex. */
  gem: string;
  /** Emissive tint for high-tier rune inlays & slash glow. */
  emissive: string;
  emissiveIntensity: number;
  /** Outer crescent ribbon color for melee slash arcs. */
  slashColor: string;
  /** Bright inner leading edge color for melee slash arcs. */
  slashCore: string;
  /** Matte/satin painterly roughness (avoids harsh plastic glare). */
  roughness: number;
  /** Controlled Twilight Princess metallic sheen. */
  metalness: number;
}

/**
 * Six progression tiers (Bronze -> Rune) with painterly matte/satin metallic values
 * tuned for Twilight Princess lighting without blown-out white specular glare.
 */
export const GEAR_TIER_PALETTES: Record<GearTierKey, GearTierPalette> = {
  bronze: {
    key: 'bronze',
    rank: 1,
    metal: '#b07645',
    dark: '#6d4525',
    trim: '#e8bc52',
    accent: '#7a4b2a',
    gem: '#d99b52',
    emissive: '#6e3f16',
    emissiveIntensity: 0.08,
    slashColor: '#e7b97d',
    slashCore: '#fff1d6',
    roughness: 0.84,
    metalness: 0.3
  },
  iron: {
    key: 'iron',
    rank: 2,
    metal: '#82888f',
    dark: '#4a4f57',
    trim: '#e8bc52',
    accent: '#596069',
    gem: '#9fb2c2',
    emissive: '#334155',
    emissiveIntensity: 0.08,
    slashColor: '#cfd8e3',
    slashCore: '#f8fafc',
    roughness: 0.82,
    metalness: 0.34
  },
  steel: {
    key: 'steel',
    rank: 3,
    metal: '#c4ccd4',
    dark: '#68717d',
    trim: '#e8bc52',
    accent: '#8e2430',
    gem: '#cbd5e1',
    emissive: '#475569',
    emissiveIntensity: 0.1,
    slashColor: '#f5e6c8',
    slashCore: '#fffaf0',
    roughness: 0.8,
    metalness: 0.38
  },
  mithril: {
    key: 'mithril',
    rank: 4,
    metal: '#3f63b5',
    dark: '#22366d',
    trim: '#e8bc52',
    accent: '#3f63b5',
    gem: '#93c5fd',
    emissive: '#2563eb',
    emissiveIntensity: 0.42,
    slashColor: '#8ec5ff',
    slashCore: '#e8f5ff',
    roughness: 0.79,
    metalness: 0.38
  },
  adamant: {
    key: 'adamant',
    rank: 5,
    metal: '#3d7550',
    dark: '#21422c',
    trim: '#e8bc52',
    accent: '#3d7550',
    gem: '#86efac',
    emissive: '#16a34a',
    emissiveIntensity: 0.48,
    slashColor: '#6ee7a8',
    slashCore: '#fef08a',
    roughness: 0.78,
    metalness: 0.39
  },
  rune: {
    key: 'rune',
    rank: 6,
    metal: '#38bfd4',
    dark: '#165a6e',
    trim: '#e8bc52',
    accent: '#38bfd4',
    gem: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 1.25,
    slashColor: '#38d9f5',
    slashCore: '#e0fbff',
    roughness: 0.78,
    metalness: 0.4
  }
};

export const TERRAIN_SPLAT_BLEND_CONFIG = {
  cobbleFeather: [-0.85, 1.35] as const,
  cobbleFbmWeight: 0.92,
  dirtFeather: [-0.95, 1.95] as const,
  dirtFbmWeight: 1.18,
  mossFeather: [-0.8, 1.65] as const,
  mossFbmWeight: 1.05,
  pondBankInner: [0.82, 1.16] as const,
  pondBankOuter: [1.22, 1.68] as const,
  riverBankInner: [2.8, 4.6] as const,
  riverBankOuter: [4.8, 7.9] as const,
  southBeachRange: [15.5, 28.0] as const,
  waterBedRange: [-0.55, 0.04] as const,
  foundationAoRange: [-0.45, 2.55] as const
};

/**
 * Resolves an itemId into one of the six metal gear tier palettes.
 * Special/wood/leather items fall back to steel (or bronze for starter tools/wood).
 */
export function resolveGearTier(itemId: string | null | undefined): GearTierPalette {
  const id = (itemId ?? '').toLowerCase();
  if (id.startsWith('rune_') || id.includes('runic_')) return GEAR_TIER_PALETTES.rune;
  if (id.startsWith('adamant_')) return GEAR_TIER_PALETTES.adamant;
  if (id.startsWith('mithril_')) return GEAR_TIER_PALETTES.mithril;
  if (id.startsWith('steel_')) return GEAR_TIER_PALETTES.steel;
  if (id.startsWith('iron_')) return GEAR_TIER_PALETTES.iron;
  if (id.startsWith('bronze_')) return GEAR_TIER_PALETTES.bronze;
  if (id.includes('magic_')) return GEAR_TIER_PALETTES.rune;
  if (id.includes('eldorian_')) return GEAR_TIER_PALETTES.adamant;
  if (id.includes('elemental_') || id.includes('yew_')) return GEAR_TIER_PALETTES.mithril;
  if (id.includes('black_') || id.includes('battlestaff')) return GEAR_TIER_PALETTES.iron;
  if (id.includes('wooden_') || id.includes('oak_') || id.includes('apprentice_')) {
    return GEAR_TIER_PALETTES.bronze;
  }
  return GEAR_TIER_PALETTES.steel;
}

function resolveWeaponPrimaryHex(itemId: string, tier: GearTierPalette): string {
  if (itemId.toLowerCase().startsWith('black_')) return '#2a2d34';
  return tier.metal;
}

function makeGearMaterial(
  params: THREE.MeshStandardMaterialParameters,
  rimStrength = 0.3,
  shadowStrength = 0.34,
  celSpecular = 0.08
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    ...params,
    roughness: Math.max(params.roughness ?? 0.82, 0.78),
    ...(params.metalness !== undefined ? { metalness: Math.min(params.metalness, 0.4) } : {})
  });
  applyTwilightShader(mat, {
    rimStrength: Math.min(rimStrength, 0.34),
    shadowStrength,
    celSpecular: Math.min(celSpecular, 0.1)
  });
  mat.userData.ownedByEquip = true;
  return mat;
}

function makeGemMaterial(tier: GearTierPalette): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: tier.gem,
    emissive: tier.emissive,
    emissiveIntensity: Math.max(0.18, tier.emissiveIntensity),
    roughness: 0.22,
    metalness: 0.26
  });
  mat.userData.ownedByEquip = true;
  return mat;
}

function makeRuneGlowMaterial(tier: GearTierPalette): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: tier.gem,
    emissive: tier.emissive,
    emissiveIntensity: tier.rank >= 6 ? 1.55 : tier.rank >= 5 ? 0.65 : 0.48,
    roughness: 0.18,
    metalness: 0.2
  });
  mat.userData.ownedByEquip = true;
  return mat;
}

/** Disposes geometries and equipment/VFX-owned materials recursively. */
export function disposeObject3D(root: THREE.Object3D, forceAllMaterials = false): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      if (typeof obj.geometry?.dispose === 'function') {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (forceAllMaterials || m.userData?.ownedByEquip || m.userData?.ownedByTerrainProp) {
          const std = m as THREE.MeshStandardMaterial;
          if (m.userData?.ownedCanvasTexture && std.map && typeof std.map.dispose === 'function') {
            std.map.dispose();
          }
          if (typeof m.dispose === 'function') {
            m.dispose();
          }
        }
      }
    }
  });
}

// ============================================================================
// 1. Directional Wooden Signpost with Canvas Label & jsdom Pure-Color Fallback
// ============================================================================

export interface SignpostArmSpec {
  label: string;
  /** Yaw angle in radians around Y where the pointed tip faces (0 = +X, PI/2 = -Z). */
  direction: number;
  /** Optional vertical offset from top bracket (negative = lower). */
  heightOffset?: number;
  /** Optional base plank tint hex. */
  plankColor?: string;
}

export interface DirectionalSignpostOptions {
  arms: SignpostArmSpec[];
  height?: number;
  woodMat?: THREE.Material;
  darkWoodMat?: THREE.Material;
  ironMat?: THREE.Material;
  stoneMat?: THREE.Material;
  seed?: number;
}

function createSignPlankTexture(label: string, baseHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  canvas.width = 512;
  canvas.height = 128;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;

  // Painted weathered wood plank background
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle wood-grain horizontal strokes
  ctx.fillStyle = 'rgba(32, 20, 12, 0.16)';
  for (let i = 0; i < 14; i++) {
    const gy = 6 + i * 9;
    ctx.fillRect(0, gy, canvas.width, i % 3 === 0 ? 3 : 1.5);
  }
  ctx.fillStyle = 'rgba(235, 208, 162, 0.08)';
  for (let i = 0; i < 7; i++) {
    ctx.fillRect(18 + i * 31, 14 + (i % 4) * 24, 180 + (i % 3) * 40, 2);
  }

  // Carved border trim
  ctx.strokeStyle = 'rgba(42, 26, 15, 0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.strokeStyle = 'rgba(232, 188, 82, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

  // Crisp carved lettering centered safely inside the plank body
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(26, 16, 10, 0.78)';
  ctx.fillText(label, canvas.width * 0.5 + 2, canvas.height * 0.52 + 2, canvas.width - 44);
  ctx.fillStyle = '#f4e8cc';
  ctx.fillText(label, canvas.width * 0.5, canvas.height * 0.52, canvas.width - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPointedPlankGeometry(length: number, height: number, thickness: number): THREE.ExtrudeGeometry {
  const tip = height * 0.52;
  const body = Math.max(0.25, length - tip);
  const shape = new THREE.Shape();
  shape.moveTo(0, -height * 0.5);
  shape.lineTo(body, -height * 0.5);
  shape.lineTo(length, 0);
  shape.lineTo(body, height * 0.5);
  shape.lineTo(0, height * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.01
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a carved medieval wooden signpost with beveled stone base collar,
 * iron strap collars, finial cap, and pointed directional planks with canvas-rendered
 * labels (falling back safely to pure-color wood planks when canvas 2D is unavailable).
 */
export function createDirectionalSignpost(options: DirectionalSignpostOptions): THREE.Group {
  const group = new THREE.Group();
  const height = options.height ?? 2.38;
  group.name = 'directionalSignpost';
  group.userData.terrainProp = 'signpost';
  group.userData.labels = options.arms.map((a) => a.label);

  const ownedWood =
    options.woodMat ??
    makeSignpostMat('#6f4929', 0.88, 0.04, 0.28);
  const ownedDarkWood =
    options.darkWoodMat ??
    makeSignpostMat('#4a2f1a', 0.9, 0.04, 0.24);
  const ownedIron =
    options.ironMat ??
    makeSignpostMat('#343942', 0.8, 0.34, 0.3);
  const ownedStone =
    options.stoneMat ??
    makeSignpostMat('#6d6860', 0.92, 0.03, 0.24);

  // Grounded stone collar plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.26, 8), ownedStone);
  plinth.position.y = 0.12;
  const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.08, 8), ownedStone);
  plinthCap.position.y = 0.28;
  group.add(plinth, plinthCap);

  // Turned octagonal carved timber post
  const postPts = [
    new THREE.Vector2(0.115, 0.05),
    new THREE.Vector2(0.105, 0.36),
    new THREE.Vector2(0.088, height * 0.42),
    new THREE.Vector2(0.096, height * 0.62),
    new THREE.Vector2(0.082, height - 0.18),
    new THREE.Vector2(0.104, height - 0.08),
    new THREE.Vector2(0.09, height),
    new THREE.Vector2(0.0, height + 0.14)
  ];
  const post = new THREE.Mesh(new THREE.LatheGeometry(postPts, 8), ownedWood);
  group.add(post);

  // Lower & upper iron strap collars with rivets
  for (const collarY of [0.46, height - 0.24]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.016, 6, 12), ownedIron);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = collarY;
    group.add(collar);
  }

  // Finial iron cap ring
  const finialCap = new THREE.Mesh(new THREE.ConeGeometry(0.118, 0.16, 8), ownedIron);
  finialCap.position.y = height + 0.12;
  group.add(finialCap);

  // Pointed directional sign planks
  const armBaseY = height - 0.38;
  let canvasCount = 0;
  for (let i = 0; i < options.arms.length; i++) {
    const arm = options.arms[i];
    const armPivot = new THREE.Group();
    const y = armBaseY + (arm.heightOffset ?? -i * 0.34);
    armPivot.position.y = y;
    armPivot.rotation.y = arm.direction;

    const plankLen = Math.max(1.06, Math.min(1.52, 0.62 + arm.label.length * 0.058));
    const plankH = 0.26;
    const plankThickness = 0.05;
    const plankGeo = createPointedPlankGeometry(plankLen, plankH, plankThickness);
    const baseHex = arm.plankColor ?? (i % 2 === 0 ? '#78502e' : '#684426');
    const tex = createSignPlankTexture(arm.label, baseHex);
    if (tex) canvasCount++;

    const plankMat = new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.88,
      metalness: 0.02
    });
    applyTwilightShader(plankMat, { rimStrength: 0.24, shadowStrength: 0.2, celSpecular: 0.04 });
    plankMat.userData.ownedByTerrainProp = true;
    plankMat.userData.signLabel = arm.label;

    const plank = new THREE.Mesh(plankGeo, plankMat);
    plank.name = `signPlank_${arm.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    plank.userData.signLabel = arm.label;
    plank.position.set(0.06, 0, 0);

    // Mount dedicated front & back label planes centered inside the rectangular body
    // (away from bracket and pointed tip), with back plane rotated PI around Y so text
    // reads left-to-right from BOTH sides.
    if (tex) {
      const bodyLen = plankLen - plankH * 0.52;
      const labelStartX = 0.14;
      const labelW = Math.max(0.42, bodyLen - labelStartX - 0.04);
      const labelH = plankH * 0.82;
      const labelCenterX = 0.06 + labelStartX + labelW * 0.5;
      const faceZ = plankThickness * 0.5 + 0.013;

      const frontMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.02,
        map: tex,
        side: THREE.FrontSide
      });
      applyTwilightShader(frontMat, { rimStrength: 0.24, shadowStrength: 0.2, celSpecular: 0.04 });
      frontMat.userData.ownedByTerrainProp = true;
      frontMat.userData.ownedCanvasTexture = true;
      frontMat.userData.signLabel = arm.label;

      const backMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.02,
        map: tex,
        side: THREE.FrontSide
      });
      applyTwilightShader(backMat, { rimStrength: 0.24, shadowStrength: 0.2, celSpecular: 0.04 });
      backMat.userData.ownedByTerrainProp = true;
      backMat.userData.signLabel = arm.label;

      const labelGeo = new THREE.PlaneGeometry(labelW, labelH);
      const frontLabel = new THREE.Mesh(labelGeo, frontMat);
      frontLabel.position.set(labelCenterX, 0, faceZ);
      frontLabel.userData.signLabel = arm.label;
      frontLabel.userData.signFace = 'front';

      const backLabel = new THREE.Mesh(labelGeo, backMat);
      backLabel.position.set(labelCenterX, 0, -faceZ);
      backLabel.rotation.y = Math.PI;
      backLabel.userData.signLabel = arm.label;
      backLabel.userData.signFace = 'back';

      armPivot.add(frontLabel, backLabel);
    }

    // Iron collar strap clamping the plank to the post
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.106, plankH + 0.04, 8), ownedIron);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, plankH + 0.03, 0.08), ownedDarkWood);
    bracket.position.set(0.06, 0, 0);

    // Iron nail studs positioned clear of the label planes
    for (const ny of [-0.06, 0.06]) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 5), ownedIron);
      nail.position.set(0.15, ny, 0.039);
      const nailBack = nail.clone();
      nailBack.position.z = -0.039;
      armPivot.add(nail, nailBack);
    }

    // Small angled underside wooden brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.045), ownedDarkWood);
    brace.position.set(0.16, -0.18, 0);
    brace.rotation.z = 0.56;

    armPivot.add(strap, bracket, plank, brace);
    group.add(armPivot);
  }

  group.userData.usesCanvasLabels = canvasCount > 0;
  applyShadowRecursive(group);
  return group;
}

function makeSignpostMat(
  color: string,
  roughness: number,
  metalness: number,
  rimStrength: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  applyTwilightShader(mat, { rimStrength, shadowStrength: 0.22, celSpecular: 0.05 });
  mat.userData.ownedByTerrainProp = true;
  return mat;
}

// ============================================================================
// 2. Mossy Stepping Stones (Non-blocking, beveled flat weathered slabs)
// ============================================================================

export interface SteppingStoneClusterOptions {
  /** Explicit world (x, z) coordinates for stone slabs. */
  points?: Array<[number, number]>;
  /** Optional random cluster center when points are omitted. */
  centerX?: number;
  centerZ?: number;
  count?: number;
  spread?: number;
  seed?: number;
  getHeight: (x: number, z: number) => number;
  stoneMat?: THREE.Material;
  mossMat?: THREE.Material;
  name?: string;
}

function createWeatheredSlabGeometry(radiusX: number, radiusZ: number, thickness: number, seed: number): THREE.ExtrudeGeometry {
  const verts = 8;
  const shape = new THREE.Shape();
  for (let i = 0; i < verts; i++) {
    const a = (i / verts) * Math.PI * 2;
    const jitter = 0.8 + 0.26 * Math.sin(a * 3 + seed * 1.9) + 0.12 * Math.cos(a * 5 - seed * 0.7);
    const px = Math.cos(a) * radiusX * jitter;
    const py = Math.sin(a) * radiusZ * jitter;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.04,
    bevelThickness: 0.025
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds beveled, mossy weathered stepping stones seated flush into terrain (`y + 0.02`).
 * Explicitly non-raycast-blocking and non-colliding.
 */
export function createMossySteppingStones(options: SteppingStoneClusterOptions): THREE.Group {
  const group = new THREE.Group();
  group.name = options.name ?? 'mossySteppingStones';
  group.userData.terrainProp = 'stepping_stone';

  const stoneMat =
    options.stoneMat ??
    makeSignpostMat('#7f7b72', 0.91, 0.02, 0.22);
  const mossMat =
    options.mossMat ??
    new THREE.MeshStandardMaterial({
      color: '#4c6137',
      emissive: '#1e2914',
      emissiveIntensity: 0.28,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.FrontSide
    });
  if (!options.mossMat) {
    applyTwilightShader(mossMat as THREE.MeshStandardMaterial, {
      rimStrength: 0.24,
      shadowStrength: 0.18,
      celSpecular: 0.03
    });
    mossMat.userData.ownedByTerrainProp = true;
  }

  let s = (options.seed ?? 1337) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const coords: Array<[number, number]> = options.points ? [...options.points] : [];
  if (coords.length === 0 && options.centerX !== undefined && options.centerZ !== undefined) {
    const count = options.count ?? 6;
    const spread = options.spread ?? 2.2;
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * spread;
      coords.push([options.centerX + Math.cos(a) * r, options.centerZ + Math.sin(a) * r]);
    }
  }

  for (let i = 0; i < coords.length; i++) {
    const [sx, sz] = coords[i];
    const sy = options.getHeight(sx, sz);
    const rx = 0.26 + rand() * 0.2;
    const rz = 0.22 + rand() * 0.17;
    const slabGeo = createWeatheredSlabGeometry(rx, rz, 0.055, i * 2.13 + rand() * 5);
    const slab = new THREE.Mesh(slabGeo, stoneMat);
    slab.position.set(sx, sy + 0.02, sz);
    slab.rotation.y = rand() * Math.PI * 2;
    slab.receiveShadow = true;
    slab.castShadow = false;
    slab.raycast = () => {};
    slab.userData.terrainProp = 'stepping_stone';
    group.add(slab);

    // 1-2 low mossy rim accents tucked along the slab perimeter (FrontSide upward dome)
    const mossCount = 1 + (i % 2);
    for (let m = 0; m < mossCount; m++) {
      const ma = rand() * Math.PI * 2;
      const mossGeo = new THREE.SphereGeometry(0.1 + rand() * 0.06, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
      mossGeo.scale(1.15, 0.28, 0.9);
      const moss = new THREE.Mesh(mossGeo, mossMat);
      moss.position.set(
        sx + Math.cos(ma) * rx * 0.68,
        sy + 0.045,
        sz + Math.sin(ma) * rz * 0.68
      );
      moss.rotation.y = rand() * Math.PI * 2;
      moss.receiveShadow = true;
      moss.castShadow = false;
      moss.raycast = () => {};
      moss.userData.terrainProp = 'stepping_stone';
      group.add(moss);
    }
  }

  group.raycast = () => {};
  return group;
}

// ============================================================================
// 3. Low Painterly Lawn Wildflower Field (FrontSide, upward-biased normals)
// ============================================================================

export interface WildflowerRegion {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
}

export interface LawnWildflowerFieldOptions {
  regions: WildflowerRegion[];
  getHeight: (x: number, z: number) => number;
  isExcluded: (x: number, z: number, y: number) => boolean;
  timeUniform?: { value: number };
  seed?: number;
  maxCount?: number;
}

/**
 * Builds a single miniature wildflower clump geometry using double-wound FrontSide
 * faces and upward-biased vertex normals so back-faces NEVER render black.
 */
function createWildflowerClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];

  const cStemBase = new THREE.Color('#324626');
  const cStemTip = new THREE.Color('#536b38');
  const cPetal = new THREE.Color('#f7f2e8'); // Tinted per instance by painterly palette
  const cCenter = new THREE.Color('#d8b85a');

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    nx = 0,
    ny = 0.96,
    nz = 0
  ) => {
    const len = Math.hypot(nx, ny, nz) || 1;
    const nnx = nx / len;
    const nny = ny / len;
    const nnz = nz / len;
    positions.push(...a, ...b, ...c);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    normals.push(nnx, nny, nnz, nnx, nny, nnz, nnx, nny, nnz);
  };

  const pushDoubleTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
    nx = 0,
    ny = 0.96,
    nz = 0
  ) => {
    // Front face + reversed winding back face, BOTH with upward-biased normals!
    pushTri(a, b, c, ca, cb, cc, nx, ny, nz);
    pushTri(c, b, a, cc, cb, ca, -nx * 0.4, ny, -nz * 0.4);
  };

  const floretSpecs: Array<[number, number, number, number]> = [
    [0.0, 0.0, 0.24, 0.095],
    [-0.14, 0.09, 0.19, 0.078],
    [0.13, -0.1, 0.21, 0.084],
    [0.08, 0.13, 0.16, 0.07],
    [-0.11, -0.11, 0.18, 0.072]
  ];

  for (const [fx, fz, fh, pr] of floretSpecs) {
    // Short tapered stem blade (front + reversed back, FrontSide)
    pushDoubleTri(
      [fx - 0.016, 0, fz],
      [fx + 0.016, 0, fz],
      [fx, fh, fz],
      cStemBase,
      cStemBase,
      cStemTip,
      0,
      0.92,
      0.16
    );
    // Low cupped 5-petal star blossom facing skyward
    const petals = 5;
    for (let p = 0; p < petals; p++) {
      const a0 = (p / petals) * Math.PI * 2;
      const aMid = ((p + 0.5) / petals) * Math.PI * 2;
      const a1 = ((p + 1) / petals) * Math.PI * 2;
      const innerR = pr * 0.28;
      pushDoubleTri(
        [fx + Math.cos(a0) * innerR, fh - 0.004, fz + Math.sin(a0) * innerR],
        [fx + Math.cos(aMid) * pr, fh + 0.022, fz + Math.sin(aMid) * pr],
        [fx + Math.cos(a1) * innerR, fh - 0.004, fz + Math.sin(a1) * innerR],
        cCenter,
        cPetal,
        cCenter,
        Math.cos(aMid) * 0.16,
        0.98,
        Math.sin(aMid) * 0.16
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Creates a lightweight single-draw-call InstancedMesh of low clustered painterly
 * wildflowers (cream, buttercup gold, twilight lavender, dusty rose) strictly
 * outside paths, plazas, pastures, docks, and water bodies.
 */
export function createLawnWildflowerField(options: LawnWildflowerFieldOptions): THREE.InstancedMesh {
  const totalBudget =
    options.maxCount ?? options.regions.reduce((sum, r) => sum + Math.max(0, r.count), 0);
  const maxCount = Math.max(1, totalBudget);

  const geo = createWildflowerClumpGeometry();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: '#353129',
    emissiveIntensity: 0.26,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.FrontSide
  });
  applyTwilightShader(mat, {
    rimStrength: 0.26,
    shadowStrength: 0.14,
    celSpecular: 0.03,
    ...(options.timeUniform
      ? { windSway: { amplitude: 0.06, speed: 1.9, timeUniform: options.timeUniform } }
      : {})
  });
  mat.userData.ownedByTerrainProp = true;

  const inst = new THREE.InstancedMesh(geo, mat, maxCount);
  inst.name = 'lawnWildflowerField';
  inst.userData.terrainProp = 'lawn_wildflower';
  inst.receiveShadow = true;
  inst.castShadow = false;
  inst.raycast = () => {};

  const palette = ['#efe8d2', '#dfbe5a', '#b89ed8', '#d4929e'];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const placedPoints: Array<[number, number]> = [];

  let s = (options.seed ?? 5279) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  let placed = 0;
  for (const region of options.regions) {
    const attempts = Math.max(region.count * 5, 16);
    let regionPlaced = 0;
    for (let a = 0; a < attempts && regionPlaced < region.count && placed < maxCount; a++) {
      const x = region.minX + rand() * (region.maxX - region.minX);
      const z = region.minZ + rand() * (region.maxZ - region.minZ);
      const y = options.getHeight(x, z);
      if (!Number.isFinite(y) || options.isExcluded(x, z, y)) continue;
      dummy.position.set(x, y - 0.015, z);
      dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
      const sc = 0.78 + rand() * 0.56;
      dummy.scale.set(sc, sc * (0.8 + rand() * 0.4), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      tint.set(palette[placed % palette.length]);
      inst.setColorAt(placed, tint);
      placedPoints.push([x, z]);
      placed++;
      regionPlaced++;
    }
  }

  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.userData.placedPoints = placedPoints;
  return inst;
}

// ============================================================================
// 4. Tiered 3D Equipment (Bronze, Iron, Steel, Mithril, Adamant, Rune)
// ============================================================================

function makeSwordBladeGeo(length: number, width: number, tipStartRatio = 0.76): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, length);
  shape.lineTo(width * 0.8, length * tipStartRatio);
  shape.lineTo(width, 0);
  shape.lineTo(-width, 0);
  shape.lineTo(-width * 0.8, length * tipStartRatio);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.009,
    bevelThickness: 0.008
  });
  geo.translate(0, 0, -0.006);
  geo.computeVertexNormals();
  return geo;
}

function makeScimitarBladeGeo(rank: number): THREE.ExtrudeGeometry {
  const curveScale = 0.92 + rank * 0.03;
  const shape = new THREE.Shape();
  shape.moveTo(-0.042, 0);
  shape.quadraticCurveTo(-0.015, 0.34, 0.078 * curveScale, 0.68);
  shape.quadraticCurveTo(0.145 * curveScale, 0.88, 0.18 * curveScale, 0.95);
  shape.quadraticCurveTo(0.185 * curveScale, 0.7, 0.112 * curveScale, 0.4);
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

function makeSweptCrossguardGeo(span: number, curveLift: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-span, curveLift);
  s.quadraticCurveTo(-span * 0.5, -0.01, -0.055, -0.025);
  s.lineTo(0.055, -0.025);
  s.quadraticCurveTo(span * 0.5, -0.01, span, curveLift);
  s.lineTo(span * 0.88, curveLift + 0.042);
  s.quadraticCurveTo(span * 0.45, 0.035, 0.048, 0.042);
  s.lineTo(-0.048, 0.042);
  s.quadraticCurveTo(-span * 0.45, 0.035, -span * 0.88, curveLift + 0.042);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.006,
    bevelThickness: 0.006
  });
  geo.center();
  return geo;
}

/**
 * Builds sculpted tiered melee weapons (sword, greatsword, scimitar, dagger, axe, pickaxe)
 * plus bows and staves via a single unified entry point.
 */
export function createTieredWeaponMesh(itemId: string, def?: ItemDef): THREE.Group {
  const lower = itemId.toLowerCase();
  if (def?.attackCategory === 'ranged' || lower.includes('bow')) {
    return buildTieredBowGroup(itemId, def).group;
  }
  if (def?.attackCategory === 'magic' || lower.includes('staff') || lower.includes('sceptre')) {
    return buildTieredStaffGroup(itemId, def).group;
  }

  const group = new THREE.Group();
  const tier = resolveGearTier(itemId);
  const rank = tier.rank;
  const primaryHex = resolveWeaponPrimaryHex(itemId, tier);
  const darkHex = lower.startsWith('black_') ? '#191c22' : tier.dark;

  const metalMat = makeGearMaterial(
    { color: primaryHex, metalness: tier.metalness, roughness: tier.roughness },
    0.32,
    0.32,
    0.09
  );
  const darkMat = makeGearMaterial(
    { color: darkHex, metalness: Math.max(0.28, tier.metalness - 0.04), roughness: tier.roughness + 0.04 },
    0.26,
    0.36,
    0.07
  );
  const trimMat = makeGearMaterial({ color: tier.trim, metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
  const leatherMat = makeGearMaterial({ color: '#573620', roughness: 0.86, metalness: 0.04 }, 0.24, 0.38, 0.03);
  const woodMat = makeGearMaterial({ color: '#7a5230', roughness: 0.84, metalness: 0.04 }, 0.24, 0.36, 0.04);
  const gemMat = makeGemMaterial(tier);
  const runeMat = makeRuneGlowMaterial(tier);

  if (lower.includes('dagger')) {
    group.name = `weapon_dagger_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.18, 10), leatherMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), trimMat);
    pommel.position.y = -0.11;
    const guard = new THREE.Mesh(
      rank >= 4 ? makeSweptCrossguardGeo(0.11, 0.025) : new THREE.BoxGeometry(0.13 + rank * 0.008, 0.026, 0.034),
      trimMat
    );
    guard.position.y = 0.095;
    const blade = new THREE.Mesh(makeSwordBladeGeo(0.38 + rank * 0.015, 0.038 + rank * 0.002, 0.58), metalMat);
    blade.position.y = 0.105;
    group.add(grip, pommel, guard, blade);
    if (rank >= 2) {
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.2, 0.028), darkMat);
      fuller.position.y = 0.22;
      group.add(fuller);
    }
    if (rank >= 4) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), gemMat);
      gem.position.set(0, -0.11, 0.028);
      group.add(gem);
    }
    if (rank >= 6) {
      const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.22, 0.032), runeMat);
      runeStrip.position.y = 0.23;
      group.add(runeStrip);
    }
  } else if (lower.includes('scimitar')) {
    group.name = `weapon_scimitar_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.22, 12), leatherMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.036 + rank * 0.002, 10, 8), trimMat);
    pommel.position.y = -0.13;
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 8, 16, Math.PI * 1.15), trimMat);
    guard.rotation.z = -Math.PI * 0.52;
    guard.position.set(0.035, 0.02, 0);
    const cross = new THREE.Mesh(
      rank >= 4 ? makeSweptCrossguardGeo(0.12 + rank * 0.01, 0.03) : new THREE.BoxGeometry(0.16, 0.028, 0.038),
      trimMat
    );
    cross.position.set(0.01, 0.1, 0);
    const blade = new THREE.Mesh(makeScimitarBladeGeo(rank), metalMat);
    blade.position.y = 0.11;
    group.add(grip, pommel, guard, cross, blade);
    if (rank >= 2) {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.5, 0.03), darkMat);
      spine.position.set(0.04, 0.44, 0);
      spine.rotation.z = -0.18;
      group.add(spine);
    }
    if (rank >= 4) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), gemMat);
      gem.position.set(0.01, 0.1, 0.032);
      group.add(gem);
    }
    if (rank >= 5) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 6), trimMat);
      crest.position.set(-0.075, 0.14, 0);
      crest.rotation.z = 0.65;
      group.add(crest);
    }
    if (rank >= 6) {
      const runeInlay = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.46, 0.034), runeMat);
      runeInlay.position.set(0.06, 0.48, 0);
      runeInlay.rotation.z = -0.2;
      group.add(runeInlay);
    }
  } else if (lower.includes('greatsword')) {
    group.name = `weapon_greatsword_${itemId}`;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 12), leatherMat);
    grip.position.y = -0.06;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 1), trimMat);
    pommel.position.y = -0.25;
    const guard = new THREE.Mesh(makeSweptCrossguardGeo(0.24 + rank * 0.016, 0.07), trimMat);
    guard.position.y = 0.11;
    const hiltGem = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), gemMat);
    hiltGem.position.set(0, 0.115, 0.038);
    const blade = new THREE.Mesh(makeSwordBladeGeo(1.28 + rank * 0.02, 0.082, 0.8), metalMat);
    blade.position.y = 0.12;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.88, 0.042), darkMat);
    fuller.position.y = 0.58;
    group.add(grip, pommel, guard, hiltGem, blade, fuller);
    if (rank >= 5) {
      for (const side of [-1, 1] as const) {
        const spur = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 5), trimMat);
        spur.position.set(side * 0.09, 0.28, 0);
        spur.rotation.z = side * -0.5;
        group.add(spur);
      }
    }
    if (rank >= 6) {
      const runeCore = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.82, 0.046), runeMat);
      runeCore.position.y = 0.6;
      group.add(runeCore);
    }
  } else if (lower.includes('pickaxe')) {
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
    if (rank >= 3) {
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.01, 6, 12), trimMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.y = 0.71;
      group.add(cap);
    }
    if (rank >= 4) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), gemMat);
      gem.position.set(0, 0.67, 0.045);
      group.add(gem);
    }
  } else if (lower.includes('axe')) {
    group.name = `weapon_axe_${itemId}`;
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.84, 10), woodMat);
    haft.position.y = 0.28;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.11, 10), darkMat);
    collar.position.y = 0.64;
    const bladeScale = 0.94 + rank * 0.04;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.06);
    bladeShape.lineTo(0.22 * bladeScale, 0.17 * bladeScale);
    bladeShape.quadraticCurveTo(0.29 * bladeScale, 0, 0.22 * bladeScale, -0.17 * bladeScale);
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
    if (rank >= 3) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 6, 12), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.7;
      group.add(band);
    }
    if (rank >= 5) {
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), gemMat);
      crest.position.set(0.08, 0.64, 0.028);
      group.add(crest);
    }
    if (rank >= 6) {
      const runeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.22, 0.036), runeMat);
      runeEdge.position.set(0.18, 0.64, 0);
      group.add(runeEdge);
    }
  } else {
    // Classic sword with progressive silhouette evolution Bronze (1) -> Rune (6)
    group.name = `weapon_sword_${itemId}`;
    const gripPts = [
      new THREE.Vector2(0.024, -0.14),
      new THREE.Vector2(0.029, -0.08),
      new THREE.Vector2(0.025, -0.02),
      new THREE.Vector2(0.029, 0.04),
      new THREE.Vector2(0.024, 0.09)
    ];
    const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 10 + rank * 2), leatherMat);
    const bladeLen = 0.88 + rank * 0.028;
    const bladeW = 0.052 + rank * 0.002;
    const blade = new THREE.Mesh(makeSwordBladeGeo(bladeLen, bladeW, 0.76), metalMat);
    blade.position.y = 0.11;

    // Pommel upgrades from simple sphere -> faceted lathe -> crowned gem pommel
    const pommel =
      rank <= 1
        ? new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), trimMat)
        : rank === 2
          ? new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.07, 8), trimMat)
          : new THREE.Mesh(new THREE.OctahedronGeometry(0.048, rank >= 5 ? 1 : 0), trimMat);
    pommel.position.y = rank <= 1 ? -0.16 : -0.17;

    // Crossguard evolves from straight bar -> flared -> swept quillons -> ornate winged guard
    const crossguard =
      rank <= 1
        ? new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.042), trimMat)
        : rank === 2
          ? new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.034, 0.046), trimMat)
          : new THREE.Mesh(makeSweptCrossguardGeo(0.145 + rank * 0.015, 0.03 + rank * 0.011), trimMat);
    crossguard.position.y = 0.1;

    group.add(grip, pommel, crossguard, blade);

    // Rank 2+ (Iron+): fuller groove & end-caps
    if (rank >= 2) {
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, bladeLen * 0.64, 0.032), darkMat);
      fuller.position.y = 0.12 + bladeLen * 0.34;
      group.add(fuller);
    }

    // Rank 3+ (Steel+): hilt collar ring & quillon caps
    if (rank >= 3) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 6, 12), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.078;
      group.add(collar);
    }

    // Rank 4+ (Mithril+): hilt gem (front & back) + central spine ridge
    if (rank >= 4) {
      const hiltGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), gemMat);
      hiltGem.position.set(0, 0.105, 0.032);
      const hiltGemBack = hiltGem.clone();
      hiltGemBack.position.z = -0.032;
      const pommelGem = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), gemMat);
      pommelGem.position.set(0, -0.215, 0);
      group.add(hiltGem, hiltGemBack, pommelGem);
    }

    // Rank 5+ (Adamant+): twin ricasso wing spurs flanking blade base
    if (rank >= 5) {
      for (const side of [-1, 1] as const) {
        const spur = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11, 5), trimMat);
        spur.position.set(side * 0.068, 0.21, 0);
        spur.rotation.z = side * -0.58;
        group.add(spur);
      }
      const gripBand = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12), trimMat);
      gripBand.rotation.x = Math.PI / 2;
      gripBand.position.y = -0.03;
      group.add(gripBand);
    }

    // Rank 6 (Rune): luminous azure rune inlays along fuller + guard crystal wings
    if (rank >= 6) {
      const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.012, bladeLen * 0.56, 0.036), runeMat);
      runeStrip.position.y = 0.16 + bladeLen * 0.34;
      group.add(runeStrip);
      for (const side of [-1, 1] as const) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), runeMat);
        shard.scale.set(0.7, 1.5, 0.7);
        shard.position.set(side * 0.22, 0.19, 0);
        shard.rotation.z = side * -0.45;
        group.add(shard);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 6, 14), runeMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.17;
      group.add(halo);
    }
  }

  group.userData.gearTier = tier.key;
  group.userData.gearRank = tier.rank;
  applyShadowRecursive(group);
  return group;
}

export function buildTieredBowGroup(
  itemId: string,
  _def?: ItemDef
): { group: THREE.Group; nockedArrow: THREE.Group } {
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
  const isMagic = itemId === 'magic_longbow';
  const staveMat = makeGearMaterial(
    { color: staveColor, roughness: isMagic ? 0.78 : 0.84, metalness: isMagic ? 0.25 : 0.05 },
    0.32,
    0.36,
    0.06
  );
  const leatherMat = makeGearMaterial({ color: '#4d301c', roughness: 0.86 }, 0.24, 0.4, 0.03);
  const tipMat = isMagic
    ? makeRuneGlowMaterial(GEAR_TIER_PALETTES.rune)
    : makeGearMaterial({ color: '#e8bc52', metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.09);
  const stringMat = new THREE.MeshBasicMaterial({ color: '#ece6da' });
  stringMat.userData.ownedByEquip = true;
  const arrowWoodMat = makeGearMaterial({ color: '#a07246', roughness: 0.84 }, 0.24, 0.38, 0.03);
  const arrowSteelMat = makeGearMaterial({ color: '#c4ccd4', metalness: 0.38, roughness: 0.8 }, 0.3, 0.32, 0.08);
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
  const bowLimb = new THREE.Mesh(
    new THREE.TubeGeometry(bowCurve, 26, isLongbow ? 0.028 : 0.026, 10, false),
    staveMat
  );
  const bowGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.16, 12), leatherMat);
  bowGrip.position.set(0, 0, arcZ);

  const bowTipTop = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 10), tipMat);
  bowTipTop.position.set(0, span + 0.02, backZ - 0.01);
  bowTipTop.rotation.x = -0.8;
  const bowTipBot = bowTipTop.clone();
  bowTipBot.position.y = -(span + 0.02);
  bowTipBot.rotation.x = Math.PI + 0.8;

  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, span * 2.02, 6),
    stringMat
  );
  bowString.position.set(0, 0, backZ);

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

export function buildTieredStaffGroup(
  itemId: string,
  _def?: ItemDef
): { group: THREE.Group; orb: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = `weapon_staff_${itemId}`;

  const specs: Record<
    string,
    { shaft: string; metal: string; orb: string; emissive: string; scale: number; height: number; shards: number }
  > = {
    apprentice_staff: { shaft: '#7a5230', metal: '#b07645', orb: '#7dd3fc', emissive: '#0284c7', scale: 0.85, height: 1.18, shards: 0 },
    battlestaff: { shaft: '#4a3525', metal: '#82888f', orb: '#67e8f9', emissive: '#06b6d4', scale: 1.0, height: 1.24, shards: 0 },
    elemental_staff: { shaft: '#8e7c58', metal: '#c4ccd4', orb: '#fbbf24', emissive: '#d97706', scale: 1.08, height: 1.26, shards: 2 },
    eldorian_staff: { shaft: '#4e3322', metal: '#e8bc52', orb: '#f87171', emissive: '#dc2626', scale: 1.18, height: 1.32, shards: 3 },
    runic_sceptre: { shaft: '#294854', metal: '#38bfd4', orb: '#67e8f9', emissive: '#0891b2', scale: 1.12, height: 1.04, shards: 4 }
  };
  const spec = specs[itemId] ?? specs.battlestaff;

  const shaftMat = makeGearMaterial({ color: spec.shaft, roughness: 0.86 }, 0.26, 0.38, 0.04);
  const metalMat = makeGearMaterial({ color: spec.metal, metalness: 0.38, roughness: 0.79 }, 0.32, 0.3, 0.09);
  const orbMat = new THREE.MeshStandardMaterial({
    color: spec.orb,
    emissive: spec.emissive,
    emissiveIntensity: 1.5,
    roughness: 0.16,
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

  for (let s = 0; s < spec.shards; s++) {
    const a = (s / spec.shards) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), orbMat);
    shard.scale.set(0.65, 1.5, 0.65);
    shard.position.set(Math.cos(a) * 0.22 * spec.scale, h + 0.11, Math.sin(a) * 0.22 * spec.scale);
    group.add(shard);
  }

  group.add(shaft, collar, orb, halo);
  applyShadowRecursive(group);
  return { group, orb };
}

function createHeraldicShieldGeo(widthScale = 1.0, pointDrop = -0.34): THREE.ExtrudeGeometry {
  const w = 0.26 * widthScale;
  const s = new THREE.Shape();
  s.moveTo(-w, 0.29);
  s.lineTo(w, 0.29);
  s.quadraticCurveTo(w * 1.05, 0.02, w * 0.85, -0.14);
  s.quadraticCurveTo(w * 0.4, pointDrop + 0.04, 0, pointDrop);
  s.quadraticCurveTo(-w * 0.4, pointDrop + 0.04, -w * 0.85, -0.14);
  s.quadraticCurveTo(-w * 1.05, 0.02, -w, 0.29);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.014,
    bevelThickness: 0.012
  });
  geo.center();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 0.65);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds distinct tiered heraldic shields:
 * Bronze round-bossed -> Iron strapped -> Steel kite -> Mithril chevron
 * -> Adamant winged -> Rune glowing-trimmed heraldic crest.
 */
export function createTieredShieldMesh(itemId: string, _def?: ItemDef): THREE.Group {
  const group = new THREE.Group();
  group.name = `shield_${itemId}`;
  const isWood = itemId === 'wooden_shield';
  const tier = resolveGearTier(itemId);
  const rank = tier.rank;

  const bodyColor = isWood
    ? '#7a5230'
    : itemId.startsWith('black_')
      ? '#2a2d34'
      : tier.metal;
  const trimColor = isWood ? '#b07645' : tier.trim;

  const bodyMat = makeGearMaterial(
    {
      color: bodyColor,
      roughness: isWood ? 0.86 : tier.roughness,
      metalness: isWood ? 0.06 : tier.metalness
    },
    0.3,
    0.34,
    0.08
  );
  const trimMat = makeGearMaterial({ color: trimColor, metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
  const darkMat = makeGearMaterial({ color: tier.dark, metalness: 0.34, roughness: 0.82 }, 0.26, 0.38, 0.06);
  const gemMat = makeGemMaterial(tier);
  const runeMat = makeRuneGlowMaterial(tier);

  if (isWood || rank === 1) {
    // Wooden buckler or Bronze round-bossed shield
    const r = isWood ? 0.28 : 0.3;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.042, 20), bodyMat);
    body.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.005, 0.024, 8, 24), trimMat);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), trimMat);
    boss.scale.set(1, 1, 0.56);
    boss.position.z = 0.026;
    group.add(body, rim, boss);
    if (!isWood) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), trimMat);
        rivet.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.026);
        group.add(rivet);
      }
    }
  } else if (rank === 2) {
    // Iron strapped heater shield
    const shieldGeo = createHeraldicShieldGeo(0.96, -0.26);
    const body = new THREE.Mesh(shieldGeo, bodyMat);
    const rim = new THREE.Mesh(shieldGeo, darkMat);
    rim.scale.set(1.07, 1.07, 0.62);
    rim.position.z = -0.012;
    const vStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.03), trimMat);
    vStrap.position.z = 0.026;
    const hStrap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.052, 0.03), trimMat);
    hStrap.position.set(0, 0.08, 0.026);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), trimMat);
    boss.scale.set(1, 1, 0.5);
    boss.position.z = 0.044;
    group.add(rim, body, vStrap, hStrap, boss);
    for (const [rx, ry] of [[-0.18, 0.2], [0.18, 0.2], [-0.17, -0.04], [0.17, -0.04], [0, -0.22], [0, 0.22]]) {
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 5), trimMat);
      rivet.position.set(rx, ry, 0.03);
      group.add(rivet);
    }
  } else {
    // Steel kite (3), Mithril chevron (4), Adamant winged (5), Rune glowing heraldic crest (6)
    const shieldGeo = createHeraldicShieldGeo(1.0 + (rank - 3) * 0.04, -0.34 - (rank - 3) * 0.02);
    const body = new THREE.Mesh(shieldGeo, bodyMat);
    const rim = new THREE.Mesh(shieldGeo, trimMat);
    rim.scale.set(1.08, 1.07, 0.6);
    rim.position.z = -0.012;
    group.add(rim, body);

    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), rank >= 4 ? gemMat : trimMat);
    boss.scale.set(1, 1, 0.52);
    boss.position.z = 0.052;
    group.add(boss);

    // Heraldic emblem
    const emShape = new THREE.Shape();
    emShape.moveTo(0, 0.18);
    emShape.lineTo(0.075, 0.04);
    emShape.lineTo(0.155, 0.12);
    emShape.lineTo(0.09, -0.06);
    emShape.lineTo(0, -0.18);
    emShape.lineTo(-0.09, -0.06);
    emShape.lineTo(-0.155, 0.12);
    emShape.lineTo(-0.075, 0.04);
    emShape.closePath();
    const emGeo = new THREE.ExtrudeGeometry(emShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.004,
      bevelThickness: 0.004
    });
    emGeo.center();
    const emblem = new THREE.Mesh(emGeo, rank >= 6 ? runeMat : trimMat);
    emblem.position.z = 0.042;
    group.add(emblem);

    // Rivets
    for (const [rx, ry] of [[-0.2, 0.22], [0.2, 0.22], [-0.19, -0.05], [0.19, -0.05], [0, -0.3]]) {
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 5), trimMat);
      rivet.position.set(rx, ry, 0.028);
      group.add(rivet);
    }

    // Mithril+: raised chevron bars & crown brow bar
    if (rank >= 4) {
      for (const side of [-1, 1] as const) {
        const chev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.022), trimMat);
        chev.position.set(side * 0.085, -0.14, 0.04);
        chev.rotation.z = side * 0.58;
        group.add(chev);
      }
      const crownBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.038, 0.026), trimMat);
      crownBar.position.set(0, 0.285, 0.03);
      group.add(crownBar);
    }

    // Adamant+: layered flanking heraldic wing plates
    if (rank >= 5) {
      for (const side of [-1, 1] as const) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 4), trimMat);
        wing.position.set(side * 0.3, 0.16, 0.0);
        wing.rotation.z = side * -0.58;
        wing.scale.set(0.85, 1, 0.45);
        group.add(wing);
      }
    }

    // Rune: glowing azure trim border inlay + crest diamond
    if (rank >= 6) {
      const runeRim = new THREE.Mesh(shieldGeo, runeMat);
      runeRim.scale.set(1.045, 1.035, 0.48);
      runeRim.position.z = 0.01;
      group.add(runeRim);
      const topCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), runeMat);
      topCrystal.position.set(0, 0.35, 0.025);
      group.add(topCrystal);
    }
  }

  group.position.set(-0.12, -0.28, 0.17);
  group.rotation.y = -0.38;
  group.userData.gearTier = tier.key;
  group.userData.gearRank = tier.rank;
  applyShadowRecursive(group);
  return group;
}

export interface TieredLegsArmorResult {
  waistGroup: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
}

export function createTieredLegsArmorGroups(itemId: string, _def?: ItemDef): TieredLegsArmorResult {
  const waistGroup = new THREE.Group();
  waistGroup.name = `legs_waist_${itemId}`;
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();

  const isRobe = itemId === 'mystic_robe_bottom';
  const isLeather = itemId === 'leather_chaps' || itemId === 'wyrmhide_chaps';
  const tier = resolveGearTier(itemId);
  const rank = tier.rank;

  const makeSingleLeg = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    if (isRobe) {
      const mat = makeGearMaterial({ color: '#2b3e7a', roughness: 0.86 }, 0.28, 0.36, 0.04);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.36, 14), mat);
      cuff.position.y = -0.22;
      g.add(cuff);
    } else if (isLeather) {
      const color = itemId === 'wyrmhide_chaps' ? '#7a2822' : '#7c5130';
      const mat = makeGearMaterial({ color, roughness: 0.85 }, 0.26, 0.38, 0.04);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.098, 0.32, 14), mat);
      thigh.position.y = -0.17;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.094, 12, 8), mat);
      knee.scale.set(0.95, 0.88, 1.05);
      knee.position.set(0, -0.33, 0.022);
      g.add(thigh, knee);
    } else {
      const metalHex = itemId.startsWith('black_') ? '#2a2d34' : tier.metal;
      const metalMat = makeGearMaterial(
        { color: metalHex, metalness: tier.metalness, roughness: tier.roughness },
        0.32,
        0.32,
        0.09
      );
      const trimMat = makeGearMaterial({ color: tier.trim, metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
      const runeMat = makeRuneGlowMaterial(tier);

      const cuisse = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.098, 0.3, 14), metalMat);
      cuisse.position.y = -0.16;
      const kneeCop = new THREE.Mesh(new THREE.SphereGeometry(0.096, 12, 10), metalMat);
      kneeCop.scale.set(0.96, 0.92, 1.12);
      kneeCop.position.set(0, -0.33, 0.028);
      const greavePts = [
        new THREE.Vector2(0.078, -0.61),
        new THREE.Vector2(0.09, -0.48),
        new THREE.Vector2(0.104, -0.34)
      ];
      const greave = new THREE.Mesh(new THREE.LatheGeometry(greavePts, 14), metalMat);
      g.add(cuisse, kneeCop, greave);

      // Steel+: ankle cuff & knee rim
      if (rank >= 3) {
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 14), trimMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.57;
        const kneeRim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.01, 6, 14), trimMat);
        kneeRim.rotation.x = Math.PI / 2 - 0.18;
        kneeRim.position.set(0, -0.31, 0.02);
        g.add(cuff, kneeRim);
      }

      // Mithril+: outer knee wing fin
      if (rank >= 4) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 5), trimMat);
        wing.position.set(side * 0.102, -0.33, 0.02);
        wing.rotation.z = side * -1.1;
        g.add(wing);
      }

      // Adamant+: shin ridge plate
      if (rank >= 5) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.24, 0.03), trimMat);
        ridge.position.set(0, -0.47, 0.092);
        g.add(ridge);
      }

      // Rune: glowing shin rune inlay
      if (rank >= 6) {
        const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.2, 0.036), runeMat);
        inlay.position.set(0, -0.47, 0.096);
        g.add(inlay);
      }
    }
    return g;
  };

  if (isRobe) {
    const robeMat = makeGearMaterial({ color: '#2b3e7a', roughness: 0.86, side: THREE.DoubleSide }, 0.28, 0.36, 0.04);
    const goldMat = makeGearMaterial({ color: '#e8bc52', metalness: 0.36, roughness: 0.78 }, 0.32, 0.3, 0.09);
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
      : itemId.startsWith('black_')
        ? '#2a2d34'
        : tier.metal;
    const mat = makeGearMaterial(
      { color, metalness: isLeather ? 0.08 : tier.metalness, roughness: isLeather ? 0.85 : tier.roughness },
      0.3,
      0.34,
      0.08
    );
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.38), mat);
    tasset.position.y = 0.04;
    waistGroup.add(tasset);

    if (!isLeather && rank >= 4) {
      const trimMat = makeGearMaterial({ color: tier.trim, metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
      for (const side of [-1, 1] as const) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, 0.03), trimMat);
        plate.position.set(side * 0.19, -0.05, 0.2);
        plate.rotation.z = side * 0.14;
        waistGroup.add(plate);
      }
    }
  }

  leftLegGroup.add(makeSingleLeg(-1));
  rightLegGroup.add(makeSingleLeg(1));
  applyShadowRecursive(waistGroup);
  applyShadowRecursive(leftLegGroup);
  applyShadowRecursive(rightLegGroup);
  return { waistGroup, leftLegGroup, rightLegGroup };
}

/**
 * Builds distinct sculpted tiered armor meshes for 'head', 'body', and 'legs'.
 * For 'legs', returns a wrapper Group carrying userData.{waistGroup,leftLegGroup,rightLegGroup}.
 */
export function createTieredArmorMesh(
  slot: 'head' | 'body' | 'legs',
  itemId: string,
  def?: ItemDef
): THREE.Group {
  const tier = resolveGearTier(itemId);
  const rank = tier.rank;

  if (slot === 'legs') {
    const built = createTieredLegsArmorGroups(itemId, def);
    const wrapper = new THREE.Group();
    wrapper.name = `legs_${itemId}`;
    wrapper.userData.gearTier = tier.key;
    wrapper.userData.gearRank = rank;
    wrapper.userData.waistGroup = built.waistGroup;
    wrapper.userData.leftLegGroup = built.leftLegGroup;
    wrapper.userData.rightLegGroup = built.rightLegGroup;
    wrapper.add(built.waistGroup, built.leftLegGroup, built.rightLegGroup);
    return wrapper;
  }

  const group = new THREE.Group();
  group.name = `${slot}_${itemId}`;
  group.userData.gearTier = tier.key;
  group.userData.gearRank = rank;

  const metalHex = itemId.startsWith('black_') ? '#2a2d34' : tier.metal;
  const darkHex = itemId.startsWith('black_') ? '#191c22' : tier.dark;
  const metalMat = makeGearMaterial(
    { color: metalHex, metalness: tier.metalness, roughness: tier.roughness },
    0.32,
    0.32,
    0.09
  );
  const darkMat = makeGearMaterial(
    { color: darkHex, metalness: Math.max(0.28, tier.metalness - 0.04), roughness: tier.roughness + 0.04 },
    0.28,
    0.36,
    0.07
  );
  const trimMat = makeGearMaterial({ color: tier.trim, metalness: 0.38, roughness: 0.78 }, 0.32, 0.3, 0.1);
  const plumeMat = makeGearMaterial({ color: tier.accent, roughness: 0.86, metalness: 0.04 }, 0.28, 0.34, 0.04);
  const gemMat = makeGemMaterial(tier);
  const runeMat = makeRuneGlowMaterial(tier);

  if (slot === 'head') {
    if (itemId === 'leather_cowl') {
      const leatherMat = makeGearMaterial({ color: '#6b4528', roughness: 0.87, side: THREE.DoubleSide }, 0.26, 0.38, 0.03);
      const lTrimMat = makeGearMaterial({ color: '#a07246', roughness: 0.84 }, 0.26, 0.36, 0.03);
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
      const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.042, 10, 20), lTrimMat);
      neckCollar.rotation.x = Math.PI / 2;
      neckCollar.position.set(0, 0.06, -0.01);
      const browTrim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 8, 22), lTrimMat);
      browTrim.rotation.x = Math.PI / 2 - 0.12;
      browTrim.position.set(0, 0.31, 0.01);
      group.add(shell, neckCollar, browTrim);
    } else if (itemId === 'mystic_hat') {
      const clothMat = makeGearMaterial({ color: '#2b3e7a', roughness: 0.86, side: THREE.DoubleSide }, 0.28, 0.36, 0.04);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.032, 24), clothMat);
      brim.position.set(0, 0.31, -0.01);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.48, 20), clothMat);
      cone.position.set(0, 0.54, -0.03);
      cone.rotation.x = -0.18;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 8, 22), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.34, -0.01);
      group.add(brim, cone, band);
    } else {
      // Sculpted helmet silhouettes: Bronze cap -> Iron kettle -> Steel barbute -> Mithril/Adamant/Rune crested greathelms
      const helmPts =
        rank === 1
          ? [
              new THREE.Vector2(0.198, 0.24),
              new THREE.Vector2(0.224, 0.3),
              new THREE.Vector2(0.21, 0.39),
              new THREE.Vector2(0.13, 0.46),
              new THREE.Vector2(0.0, 0.495)
            ]
          : [
              new THREE.Vector2(0.198, 0.2),
              new THREE.Vector2(0.228, 0.26),
              new THREE.Vector2(0.226, 0.34),
              new THREE.Vector2(0.19, 0.42),
              new THREE.Vector2(0.108, 0.472),
              new THREE.Vector2(0.0, 0.492)
            ];
      const helmDome = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 20), metalMat);
      helmDome.position.set(0, 0.015, -0.012);
      const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.022, 10, 24), trimMat);
      helmBand.rotation.x = Math.PI / 2;
      helmBand.position.set(0, 0.275, -0.006);
      group.add(helmDome, helmBand);

      if (rank === 2) {
        // Iron kettle helm wide sloped brim
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.31, 0.032, 20), metalMat);
        brim.position.set(0, 0.26, -0.008);
        const nasal = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 6, 8), trimMat);
        nasal.position.set(0, 0.21, 0.212);
        group.add(brim, nasal);
      } else if (rank >= 3) {
        // Steel barbute + cheek guards + ridge crest
        const nasal = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 6, 8), trimMat);
        nasal.position.set(0, 0.22, 0.212);
        const crestCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.39, 0.17),
          new THREE.Vector3(0, 0.51, 0.01),
          new THREE.Vector3(0, 0.44, -0.22)
        ]);
        const crest = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 14, 0.026, 8, false), trimMat);
        group.add(nasal, crest);
        for (const side of [-1, 1] as const) {
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), metalMat);
          cheek.scale.set(0.45, 1.05, 0.88);
          cheek.position.set(side * 0.18, 0.16, 0.02);
          group.add(cheek);
        }
      }

      // Mithril+: flowing plume + brow gem
      if (rank >= 4) {
        const plumeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.49, -0.08),
          new THREE.Vector3(0, 0.46, -0.28),
          new THREE.Vector3(0, 0.32, -0.44),
          new THREE.Vector3(0, 0.16, -0.5)
        ]);
        const plume = new THREE.Mesh(new THREE.TubeGeometry(plumeCurve, 14, 0.052, 8, false), plumeMat);
        plume.scale.set(0.65, 1.0, 1.0);
        const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), gemMat);
        browGem.position.set(0, 0.34, 0.225);
        group.add(plume, browGem);
      }

      // Adamant+: flanking paladin wing horns
      if (rank >= 5) {
        for (const side of [-1, 1] as const) {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 5), trimMat);
          wing.position.set(side * 0.24, 0.38, -0.02);
          wing.rotation.z = side * -0.62;
          wing.rotation.x = -0.25;
          group.add(wing);
        }
      }

      // Rune: luminous visor glow + crested azure fins
      if (rank >= 6) {
        const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.04), runeMat);
        visorGlow.position.set(0, 0.24, 0.205);
        const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), runeMat);
        crownGem.position.set(0, 0.56, 0.04);
        group.add(visorGlow, crownGem);
      }
    }
  } else {
    // 'body' cuirass + tassets + flared layered pauldrons
    const isRobe = itemId === 'mystic_robe_top';
    const isLeather = itemId === 'leather_body' || itemId === 'hard_leather_body' || itemId === 'wyrmhide_body';

    if (isRobe) {
      const robeMat = makeGearMaterial({ color: '#2b3e7a', roughness: 0.86, side: THREE.DoubleSide }, 0.28, 0.36, 0.04);
      const robePts = [
        new THREE.Vector2(0.0, 0.08),
        new THREE.Vector2(0.255, 0.12),
        new THREE.Vector2(0.275, 0.36),
        new THREE.Vector2(0.295, 0.54),
        new THREE.Vector2(0.2, 0.65)
      ];
      const overlay = new THREE.Mesh(new THREE.LatheGeometry(robePts, 18), robeMat);
      overlay.scale.set(1.06, 1.0, 0.86);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 8, 22), trimMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.64;
      const runeSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), trimMat);
      runeSigil.position.set(0, 0.42, 0.26);
      group.add(overlay, trim, runeSigil);
    } else if (isLeather) {
      const hideColor =
        itemId === 'wyrmhide_body' ? '#7a2822' : itemId === 'hard_leather_body' ? '#54341e' : '#7c5130';
      const hideMat = makeGearMaterial({ color: hideColor, roughness: 0.86, side: THREE.DoubleSide }, 0.26, 0.38, 0.03);
      const strapMat = makeGearMaterial({ color: '#3b2416', roughness: 0.86 }, 0.24, 0.4, 0.03);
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
      const trim = new THREE.Mesh(new THREE.TubeGeometry(plackartTrimCurve, 20, 0.013, 8, false), trimMat);
      group.add(cuirass, trim);

      // Flared layered shoulder pauldrons
      for (const side of [-1, 1] as const) {
        const p = new THREE.Group();
        const upperDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.168 + rank * 0.004, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
          darkMat
        );
        upperDome.scale.set(1.08, 0.88, 1.04);
        upperDome.rotation.z = side * -0.42;
        const upperRim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.02, 10, 20), trimMat);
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
        const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 18), trimMat);
        lowerRim.rotation.x = Math.PI / 2;
        lowerRim.rotation.y = side * 0.48;
        lowerRim.position.set(side * 0.048, -0.088, 0);

        p.add(lowerPlate, lowerRim, upperDome, upperRim);
        if (rank >= 5) {
          const flare = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 4), trimMat);
          flare.position.set(side * 0.1, 0.12, 0);
          flare.rotation.z = side * -0.7;
          p.add(flare);
        }
        p.position.set(side * 0.325, 0.6, 0);
        group.add(p);
      }

      // Steel+: sculpted waist tasset plates
      if (rank >= 3) {
        for (const side of [-1, 1] as const) {
          const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.03), metalMat);
          tasset.position.set(side * 0.16, 0.1, 0.19);
          tasset.rotation.x = -0.18;
          tasset.rotation.z = side * 0.12;
          group.add(tasset);
        }
      }

      // Mithril+: chest crest emblem
      if (rank >= 4) {
        const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), gemMat);
        chestCrest.scale.set(0.95, 1.25, 0.6);
        chestCrest.position.set(0, 0.43, 0.258);
        group.add(chestCrest);
      }

      // Rune: glowing central core inlay + gorget trim
      if (rank >= 6) {
        const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 8, 22), runeMat);
        gorget.rotation.x = Math.PI / 2;
        gorget.position.y = 0.61;
        const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), runeMat);
        runeCore.scale.set(0.85, 1.35, 0.5);
        runeCore.position.set(0, 0.43, 0.268);
        group.add(gorget, runeCore);
      }
    }
  }

  applyShadowRecursive(group);
  return group;
}

// ============================================================================
// 5. Combat VFX: Crescent Melee Slash Arc & Curved Magic Projectile Ribbon
// ============================================================================

export interface MeleeSlashArcOptions {
  itemId?: string | null;
  origin: THREE.Vector3;
  facingYaw: number;
  radius?: number;
  duration?: number;
}

export interface SlashArcEffect {
  mesh: THREE.Mesh;
  update: (dt: number) => boolean;
  dispose: () => void;
  progress: () => number;
}

/**
 * Builds a Twilight Princess / FFX crescent slash ribbon sweep tinted by weapon tier.
 * Sweeps ~180 degrees around the player's facing direction and fades cleanly over ~0.26s.
 */
export function createMeleeSlashArc(options: MeleeSlashArcOptions): SlashArcEffect {
  const tier = resolveGearTier(options.itemId);
  const radius = options.radius ?? 1.55;
  const innerRadius = radius * 0.58;
  const duration = Math.max(0.08, options.duration ?? 0.26);
  const arcSegs = 22;
  const sweepSpan = Math.PI * 1.02; // ~184 degrees crescent

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= arcSegs; i++) {
    const u = i / arcSegs;
    const angle = -sweepSpan * 0.5 + u * sweepSpan;
    // Taper width sharply at tail (u=0) and softly at tip (u=1), broadest near u=0.72
    const taper = Math.sin(Math.pow(u, 0.68) * Math.PI);
    const localInner = THREE.MathUtils.lerp(radius * 0.94, innerRadius, taper);
    const localOuter = radius * (0.94 + 0.08 * taper);
    const yLift = (u - 0.5) * 0.22;

    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    positions.push(ca * localInner, yLift, sa * localInner);
    positions.push(ca * localOuter, yLift * 0.7, sa * localOuter);
    uvs.push(u, 0, u, 1);

    if (i < arcSegs) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2);
      indices.push(a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(tier.slashColor) },
      uCore: { value: new THREE.Color(tier.slashCore) },
      uProgress: { value: 0.0 },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uCore;
      uniform float uProgress;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float edgeMask = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float rim = smoothstep(0.62, 0.96, vUv.y);
        float headWindow = smoothstep(0.0, 0.45, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float sweepMask = smoothstep(max(0.0, uProgress * 0.85 - 0.55), min(1.0, uProgress * 1.15 + 0.12), vUv.x);
        float alpha = (edgeMask * 0.65 + rim * 0.72) * headWindow * sweepMask * uOpacity;
        vec3 col = mix(uColor, uCore, clamp(rim * 0.85 + vUv.x * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(clamp(col, 0.0, 2.0), clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'meleeSlashArc';
  mesh.userData.vfx = 'melee_slash_arc';
  mesh.userData.gearTier = tier.key;
  mesh.position.set(options.origin.x, options.origin.y + 1.08, options.origin.z);
  // Three.js +Z forward maps to angle PI/2 around Y; align center of crescent with facingYaw
  const baseYaw = options.facingYaw - Math.PI * 0.5;
  mesh.rotation.order = 'YXZ';
  mesh.rotation.y = baseYaw - 0.72;
  mesh.rotation.x = 0.16;
  mesh.rotation.z = -0.22;
  mesh.renderOrder = 6;
  mesh.raycast = () => {};

  let elapsed = 0;
  let disposed = false;

  return {
    mesh,
    progress: () => Math.min(1, elapsed / duration),
    update: (dt: number): boolean => {
      if (disposed) return false;
      elapsed += Math.max(0, dt);
      const t = Math.min(1, elapsed / duration);
      mat.uniforms.uProgress.value = t;
      mat.uniforms.uOpacity.value = Math.sin(t * Math.PI * 0.92) * (1 - t * 0.55);
      // Sweep crescent dynamically across ~180 degrees around the facing direction
      mesh.rotation.y = baseYaw + THREE.MathUtils.lerp(-0.92, 0.85, t);
      const s = 0.86 + Math.sin(t * Math.PI * 0.7) * 0.24;
      mesh.scale.set(s, 1, s);
      return t < 1;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      geo.dispose();
      mat.dispose();
    }
  };
}

export interface MagicTrailOptions {
  color?: string;
  coreColor?: string;
  segments?: number;
  width?: number;
}

export interface MagicTrailEffect {
  group: THREE.Group;
  update: (dt: number, headPos: THREE.Vector3, dir: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Multi-segment tapered glowing ribbon + twinkling sparkle core trail for spell projectiles.
 * Vertices update in world space so the trail bends cleanly along curved flight arcs.
 */
export function createMagicProjectileTrail(options: MagicTrailOptions = {}): MagicTrailEffect {
  const segCount = Math.max(4, options.segments ?? 12);
  const maxWidth = options.width ?? 0.22;
  const color = new THREE.Color(options.color ?? '#38bdf8');
  const coreColor = new THREE.Color(options.coreColor ?? '#e0f2fe');

  const group = new THREE.Group();
  group.name = 'magicProjectileTrail';
  group.userData.vfx = 'magic_projectile_trail';
  group.raycast = () => {};

  const history: THREE.Vector3[] = Array.from({ length: segCount }, () => new THREE.Vector3());
  let initialized = false;

  const vertCount = segCount * 2;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1); // 0 = head, 1 = tail
    const fade = Math.max(0, 1 - t);
    const c = coreColor.clone().lerp(color, Math.min(1, t * 1.4)).multiplyScalar(fade);
    colors[i * 6] = c.r;
    colors[i * 6 + 1] = c.g;
    colors[i * 6 + 2] = c.b;
    colors[i * 6 + 3] = c.r;
    colors[i * 6 + 4] = c.g;
    colors[i * 6 + 5] = c.b;
    uvs[i * 4] = t;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = t;
    uvs[i * 4 + 3] = 1;
    if (i < segCount - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2);
      indices.push(a + 1, a + 3, a + 2);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  ribbonGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  ribbonGeo.setIndex(indices);

  const ribbonMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 5;
  ribbonMesh.raycast = () => {};
  group.add(ribbonMesh);

  // Twinkling sparkle core nodes trailing along history
  const sparkleGeo = new THREE.OctahedronGeometry(0.068, 0);
  const sparkleMat = new THREE.MeshBasicMaterial({
    color: coreColor,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkles: THREE.Mesh[] = [];
  for (let s = 0; s < 4; s++) {
    const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
    sp.renderOrder = 6;
    sp.raycast = () => {};
    sparkles.push(sp);
    group.add(sp);
  }

  const tmpDir = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);
  let animTime = 0;
  let disposed = false;

  return {
    group,
    update: (dt: number, headPos: THREE.Vector3, dir: THREE.Vector3) => {
      if (disposed) return;
      animTime += Math.max(0, dt);

      if (!initialized) {
        for (let i = 0; i < segCount; i++) {
          history[i].copy(headPos);
        }
        initialized = true;
      } else {
        for (let i = segCount - 1; i > 0; i--) {
          history[i].copy(history[i - 1]);
        }
        history[0].copy(headPos);
      }

      tmpDir.copy(dir);
      if (tmpDir.lengthSq() < 1e-6) {
        tmpDir.set(0, 0, 1);
      } else {
        tmpDir.normalize();
      }
      const ref = Math.abs(tmpDir.dot(upVec)) > 0.92 ? altUp : upVec;
      tmpSide.crossVectors(tmpDir, ref).normalize();

      const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < segCount; i++) {
        const t = i / (segCount - 1);
        const halfW = maxWidth * (1 - t * 0.92);
        const p = history[i];
        posAttr.setXYZ(
          i * 2,
          p.x + tmpSide.x * halfW,
          p.y + tmpSide.y * halfW,
          p.z + tmpSide.z * halfW
        );
        posAttr.setXYZ(
          i * 2 + 1,
          p.x - tmpSide.x * halfW,
          p.y - tmpSide.y * halfW,
          p.z - tmpSide.z * halfW
        );
      }
      posAttr.needsUpdate = true;

      for (let s = 0; s < sparkles.length; s++) {
        const hIdx = Math.min(segCount - 1, Math.round(((s + 0.5) / sparkles.length) * (segCount - 1)));
        const p = history[hIdx];
        const pulse = 0.65 + 0.45 * Math.sin(animTime * 18 + s * 1.9);
        const falloff = 1 - s / (sparkles.length + 1);
        sparkles[s].position.copy(p);
        sparkles[s].rotation.set(animTime * 4 + s, animTime * 5 + s * 1.3, 0);
        sparkles[s].scale.setScalar(Math.max(0.2, pulse * falloff));
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      ribbonGeo.dispose();
      ribbonMat.dispose();
      sparkleGeo.dispose();
      sparkleMat.dispose();
    }
  };
}

// ============================================================================
// 6. Distant World-Edge Mountain Range (Twilight Princess / FFX Horizon Ring)
// ============================================================================

export interface WorldEdgeMountainRangeOptions {
  textures?: ProceduralTextureLibrary | null;
  seed?: number;
}

type MountainSector = 'north' | 'west' | 'south' | 'east';

interface MountainPeakSpec {
  x: number;
  z: number;
  baseRadius: number;
  height: number;
  tier: 'major' | 'foothill';
  sector: MountainSector;
  seed: number;
}

const MOUNTAIN_BASE_Y = -4.0;
const MOUNTAIN_PLAYABLE_SAFE_HALF = 177.5;
const MOUNTAIN_HARBOR_SAFE_EAST_X = 256.5;
const MOUNTAIN_MAX_RADIAL_MOD = 1.08;
const MOUNTAIN_MAX_ASPECT = 1.09;

// Twilight Princess / Final Fantasy X alpine palette
const MOUNTAIN_COLOR_BASE = new THREE.Color('#595268'); // misty heather-slate base
const MOUNTAIN_COLOR_GRANITE = new THREE.Color('#7c736d'); // weathered granite
const MOUNTAIN_COLOR_WARM_CLIFF = new THREE.Color('#96897c'); // twilight-warmed cliff stone
const MOUNTAIN_COLOR_CREVICE = new THREE.Color('#4c4856'); // darker recessed crevices
const MOUNTAIN_COLOR_SNOW_COOL = new THREE.Color('#edf2f8'); // cool snow/mist summit
const MOUNTAIN_COLOR_SNOW_WARM = new THREE.Color('#f6e7dc'); // warm alpenglow summit

function mountainSmoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = THREE.MathUtils.clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

function makeMountainRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function enforceOuterPerimeterVertex(
  wx: number,
  wz: number,
  sector: MountainSector
): [number, number] {
  let outX = Number.isFinite(wx) ? wx : sector === 'west' ? -220 : sector === 'east' ? 300 : 0;
  let outZ = Number.isFinite(wz) ? wz : sector === 'north' ? -220 : sector === 'south' ? 220 : 0;

  const insidePlayable =
    Math.abs(outX) <= 176 && Math.abs(outZ) <= 176;
  const insideHarborCorridor =
    outZ >= -90 && outZ <= 100 && outX >= -176 && outX <= 255;

  if (insidePlayable || insideHarborCorridor) {
    if (sector === 'north') {
      outZ = Math.min(outZ, -MOUNTAIN_PLAYABLE_SAFE_HALF);
    } else if (sector === 'south') {
      outZ = Math.max(outZ, MOUNTAIN_PLAYABLE_SAFE_HALF);
    } else if (sector === 'west') {
      outX = Math.min(outX, -MOUNTAIN_PLAYABLE_SAFE_HALF);
    } else {
      outX = Math.max(outX, MOUNTAIN_HARBOR_SAFE_EAST_X);
    }
  }

  return [outX, outZ];
}

function clampPeakRadiusForSector(
  x: number,
  z: number,
  desiredRadius: number,
  sector: MountainSector,
  minRadius: number
): number {
  const footprintFactor = MOUNTAIN_MAX_ASPECT * MOUNTAIN_MAX_RADIAL_MOD;
  let maxAllowed = desiredRadius;

  if (sector === 'north') {
    maxAllowed = Math.min(maxAllowed, (Math.abs(z) - MOUNTAIN_PLAYABLE_SAFE_HALF) / footprintFactor);
  } else if (sector === 'south') {
    maxAllowed = Math.min(maxAllowed, (z - MOUNTAIN_PLAYABLE_SAFE_HALF) / footprintFactor);
  } else if (sector === 'west') {
    maxAllowed = Math.min(maxAllowed, (Math.abs(x) - MOUNTAIN_PLAYABLE_SAFE_HALF) / footprintFactor);
  } else {
    maxAllowed = Math.min(maxAllowed, (x - MOUNTAIN_HARBOR_SAFE_EAST_X) / footprintFactor);
  }

  return Math.max(minRadius, Math.min(desiredRadius, maxAllowed));
}

function createMountainRockMaterial(
  texSet: TextureSet | null,
  bumpScale: number,
  normalStrength: number
): THREE.MeshStandardMaterial {
  const params: THREE.MeshStandardMaterialParameters = {
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.04
  };
  if (texSet) {
    if (texSet.map) params.map = texSet.map;
    if (texSet.bumpMap) {
      params.bumpMap = texSet.bumpMap;
      params.bumpScale = bumpScale;
    }
    if (texSet.normalMap) {
      params.normalMap = texSet.normalMap;
      params.normalScale = new THREE.Vector2(normalStrength, normalStrength);
    }
    if (texSet.roughnessMap) params.roughnessMap = texSet.roughnessMap;
  }
  const mat = new THREE.MeshStandardMaterial(params);
  applyTwilightShader(mat, {
    rimStrength: 0.42,
    shadowStrength: 0.34,
    celSpecular: 0.08
  });
  mat.userData.ownedByTerrainProp = true;
  return mat;
}

/**
 * Builds a single sculpted multi-ring radial alpine peak or rocky foothill spur
 * with sharp multi-octave arête ridges, horizontal strata ledges, asymmetric
 * summit spire, elevation/ridge-crest vertex colors, and guaranteed outer-perimeter bounds.
 */
function createSculptedMountainPeakGeometry(spec: MountainPeakSpec): THREE.BufferGeometry {
  const radialSegs = 32;
  const heightRings = 18;
  const rng = makeMountainRng(spec.seed);
  const isMajor = spec.tier === 'major';

  const primaryLobes = isMajor ? 4 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 3);
  const secondaryLobes = primaryLobes * 2 + 1 + Math.floor(rng() * 2);
  const tertiaryLobes = 13 + Math.floor(rng() * 7);
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  const phase3 = rng() * Math.PI * 2;

  const aspectX = THREE.MathUtils.lerp(0.88, MOUNTAIN_MAX_ASPECT, rng());
  const aspectZ = THREE.MathUtils.lerp(0.88, MOUNTAIN_MAX_ASPECT, rng());
  const ridgeYaw = rng() * Math.PI * 2;
  const cosYaw = Math.cos(ridgeYaw);
  const sinYaw = Math.sin(ridgeYaw);

  const summitAngle = rng() * Math.PI * 2;
  const summitLean = spec.baseRadius * (isMajor ? 0.1 + rng() * 0.14 : 0.08 + rng() * 0.12);
  const summitOffX = Math.cos(summitAngle) * summitLean;
  const summitOffZ = Math.sin(summitAngle) * summitLean;

  const strataFreq = (isMajor ? 6.0 : 4.5) + rng() * 2.5;
  const strataPhase = rng() * Math.PI * 2;
  const shoulderAngle = rng() * Math.PI * 2;
  const shoulderT = 0.34 + rng() * 0.24;
  const shoulderAmp = isMajor ? 0.11 + rng() * 0.08 : 0.08 + rng() * 0.06;
  const taperExp = isMajor ? 1.24 + rng() * 0.22 : 1.04 + rng() * 0.2;
  const snowLineJitter = (rng() - 0.5) * 0.07;

  // Sunset key direction matches TWILIGHT_SUN_DIR horizontal azimuth (18, 10)
  const sunAngle = Math.atan2(10, 18);

  const vertCount = (heightRings + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];
  const tmpColor = new THREE.Color();
  const tmpRock = new THREE.Color();
  const tmpSnow = new THREE.Color();

  let vIdx = 0;
  for (let j = 0; j <= heightRings; j++) {
    const t = j / heightRings;
    const isBase = j === 0;
    const isApex = j === heightRings;

    // Concave horn profile with tiny finite apex ring for clean normals & UVs
    const taper = isApex ? 0.008 : Math.max(0.012, Math.pow(1 - t, taperExp));
    const leanFactor = Math.pow(t, 1.35);
    const ringOffX = summitOffX * leanFactor;
    const ringOffZ = summitOffZ * leanFactor;
    const ridgeFade = isApex ? 0.15 : 1 - t * 0.35;

    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const theta = u * Math.PI * 2;

      // Sharp multi-octave angular rocky ridges (arêtes)
      const r1 = 1 - Math.abs(Math.sin(primaryLobes * theta + phase1));
      const r2 = 1 - Math.abs(Math.sin(secondaryLobes * theta + phase2 + t * 1.15));
      const r3 = 1 - Math.abs(Math.sin(tertiaryLobes * theta + phase3 - t * 2.05));
      const ridgeSignal =
        0.56 * Math.pow(r1, 1.48) + 0.28 * Math.pow(r2, 1.32) + 0.16 * r3;

      // Craggy horizontal strata ledges
      const strataWave = Math.sin(t * Math.PI * strataFreq + strataPhase + r1 * 1.45);
      const strataStep =
        strataWave * 0.04 + Math.pow(Math.abs(strataWave), 3) * Math.sign(strataWave) * 0.024;

      // Asymmetric secondary buttress shoulder
      const shoulderBell = Math.exp(-Math.pow((t - shoulderT) / 0.16, 2));
      const shoulderAlign = Math.pow(Math.max(0, Math.cos(theta - shoulderAngle)), 2.5);
      const shoulder = shoulderBell * shoulderAlign * shoulderAmp;

      const radialMod = THREE.MathUtils.clamp(
        0.72 + 0.3 * ridgeSignal * ridgeFade + strataStep * (1 - t * 0.65) + shoulder,
        0.5,
        MOUNTAIN_MAX_RADIAL_MOD
      );

      const radius = spec.baseRadius * taper * radialMod;
      const ex = Math.cos(theta) * radius * aspectX;
      const ez = Math.sin(theta) * radius * aspectZ;
      const lx = ex * cosYaw - ez * sinYaw + ringOffX;
      const lz = ex * sinYaw + ez * cosYaw + ringOffZ;

      // Base ring sits exactly at local y = 0 (world y = -4.0) for zero floating gaps
      const yWarp =
        isBase || isApex
          ? 0
          : (strataWave * 0.018 + (ridgeSignal - 0.5) * 0.068) *
            spec.height *
            Math.sin(t * Math.PI);
      const ly = isBase ? 0 : isApex ? spec.height : Math.max(0.05, t * spec.height + yWarp);

      const [safeWx, safeWz] = enforceOuterPerimeterVertex(
        spec.x + lx,
        spec.z + lz,
        spec.sector
      );
      const finalLx = safeWx - spec.x;
      const finalLz = safeWz - spec.z;

      positions[vIdx * 3] = finalLx;
      positions[vIdx * 3 + 1] = ly;
      positions[vIdx * 3 + 2] = finalLz;

      uvs[vIdx * 2] = u;
      uvs[vIdx * 2 + 1] = t;

      // Elevation, ridge-crest, crevice & sun-warmed vertex coloration
      const worldAngle = Math.atan2(finalLz - ringOffZ, finalLx - ringOffX);
      const sunFace = Math.max(0, Math.cos(worldAngle - sunAngle));
      const creviceMask = mountainSmoothstep(0.46, 0.16, ridgeSignal);
      const crestMask = mountainSmoothstep(0.5, 0.9, ridgeSignal);

      // Base heather-slate -> weathered granite -> warm twilight cliff stone on sunlit ridges
      const graniteMix = mountainSmoothstep(0.1, 0.52, t);
      tmpRock.copy(MOUNTAIN_COLOR_BASE).lerp(MOUNTAIN_COLOR_GRANITE, graniteMix);
      const warmCliffMix = THREE.MathUtils.clamp(
        crestMask * (0.42 + sunFace * 0.48) * mountainSmoothstep(0.18, 0.48, t),
        0,
        1
      );
      tmpRock.lerp(MOUNTAIN_COLOR_WARM_CLIFF, warmCliffMix);

      // Deepen recessed gullies and strata undercuts into dark slate-indigo
      const strataShadow = strataWave < -0.22 ? mountainSmoothstep(-0.22, -0.85, strataWave) * 0.32 : 0;
      const darkMix = THREE.MathUtils.clamp(creviceMask * 0.68 + strataShadow, 0, 0.85);
      tmpRock.lerp(MOUNTAIN_COLOR_CREVICE, darkMix);

      // Snow / mist-kissed summits on upper ~32% of major peaks and sweeping high ridge crests
      tmpColor.copy(tmpRock);
      if (isMajor) {
        const snowLine =
          0.68 +
          snowLineJitter -
          (ridgeSignal - 0.5) * 0.18 +
          Math.sin(theta * 3 + phase1) * 0.035;
        const snowMask = mountainSmoothstep(snowLine - 0.08, snowLine + 0.09, t);
        const warmSnowMix = THREE.MathUtils.clamp(sunFace * 0.65 + (t - 0.65) * 0.85, 0, 1);
        tmpSnow.copy(MOUNTAIN_COLOR_SNOW_COOL).lerp(MOUNTAIN_COLOR_SNOW_WARM, warmSnowMix);
        tmpColor.lerp(tmpSnow, snowMask * (0.94 - creviceMask * 0.25));
      } else {
        // Subtle alpine mist frost along only the very highest foothill tips
        const mistMask = mountainSmoothstep(0.76, 0.98, t) * (0.35 + crestMask * 0.35);
        tmpSnow.copy(MOUNTAIN_COLOR_SNOW_COOL).lerp(MOUNTAIN_COLOR_SNOW_WARM, sunFace * 0.45);
        tmpColor.lerp(tmpSnow, mistMask * 0.48);
      }

      colors[vIdx * 3] = Number.isFinite(tmpColor.r) ? tmpColor.r : 0.4;
      colors[vIdx * 3 + 1] = Number.isFinite(tmpColor.g) ? tmpColor.g : 0.38;
      colors[vIdx * 3 + 2] = Number.isFinite(tmpColor.b) ? tmpColor.b : 0.45;
      vIdx++;
    }
  }

  const rowStride = radialSegs + 1;
  for (let j = 0; j < heightRings; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * rowStride + i;
      const b = a + 1;
      const c = (j + 1) * rowStride + i;
      const d = c + 1;
      // Outward-facing winding: (c - a) x (b - a) points radially outward
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Average normals across the radial UV seam and guarantee zero NaN / zero-length normals
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= heightRings; j++) {
    const i0 = j * rowStride;
    const i1 = j * rowStride + radialSegs;
    const sx = normAttr.getX(i0) + normAttr.getX(i1);
    const sy = normAttr.getY(i0) + normAttr.getY(i1);
    const sz = normAttr.getZ(i0) + normAttr.getZ(i1);
    const slen = Math.hypot(sx, sy, sz);
    if (Number.isFinite(slen) && slen >= 1e-5) {
      const nx = sx / slen;
      const ny = sy / slen;
      const nz = sz / slen;
      normAttr.setXYZ(i0, nx, ny, nz);
      normAttr.setXYZ(i1, nx, ny, nz);
    }
  }
  for (let i = 0; i < normAttr.count; i++) {
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-5) {
      normAttr.setXYZ(i, 0, 1, 0);
    } else {
      normAttr.setXYZ(i, nx / len, ny / len, nz / len);
    }
  }
  normAttr.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Builds a full 360-degree Twilight Princess / Final Fantasy X distant alpine
 * mountain range strictly outside playable bounds (`[-170, 170]^2`) and clear of
 * Dawnport's inner harbor (`x ∈ [160, 250]`), opening a dramatic golden-sunset
 * fjord sea strait near `z ≈ 6` on the eastern horizon.
 */
export function createWorldEdgeMountainRange(
  options?: WorldEdgeMountainRangeOptions
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'worldEdgeMountainRange';
  group.userData.isWorldEdgeMountainRange = true;
  group.raycast = () => {};

  const seed = options?.seed ?? 20260711;
  const rng = makeMountainRng(seed);
  const nextPeakSeed = () => Math.floor(rng() * 0x7fffffff);

  const slateTex = options?.textures?.getRepeat?.('slate', 5, 5) ?? null;
  const mossyTex = options?.textures?.getRepeat?.('mossy_stone', 5, 5) ?? null;

  const majorPeakMat = createMountainRockMaterial(slateTex, 0.42, 0.62);
  const foothillMat = createMountainRockMaterial(mossyTex, 0.36, 0.56);

  const specs: MountainPeakSpec[] = [];

  const pushSpec = (
    x: number,
    z: number,
    desiredRadius: number,
    height: number,
    tier: 'major' | 'foothill',
    sector: MountainSector
  ) => {
    const minR = tier === 'major' ? 20 : 15;
    const baseRadius = clampPeakRadiusForSector(x, z, desiredRadius, sector, minR);
    specs.push({
      x,
      z,
      baseRadius,
      height,
      tier,
      sector,
      seed: nextPeakSeed()
    });
  };

  // --- North Range (10 major peaks, 9 saddle foothills) ---
  // Centers strictly in z ∈ [-242, -210], x ∈ [-235, 285]
  const northCount = 10;
  const northXs: number[] = [];
  for (let i = 0; i < northCount; i++) {
    const u = i / (northCount - 1);
    const x = THREE.MathUtils.lerp(-226, 276, u) + (rng() - 0.5) * 8;
    const backRow = i % 2 === 0;
    const z = backRow ? -239 + rng() * 8 : -224 + rng() * 8;
    const height = backRow ? 68 + rng() * 20 : 54 + rng() * 18;
    const radius = backRow ? 26 + rng() * 6 : 23 + rng() * 5;
    northXs.push(x);
    pushSpec(x, z, radius, height, 'major', 'north');
  }
  for (let i = 0; i < northCount - 1; i++) {
    const x = (northXs[i] + northXs[i + 1]) * 0.5 + (rng() - 0.5) * 5;
    const z = i % 2 === 0 ? -219 - rng() * 8 : -226 - rng() * 10;
    pushSpec(x, z, 17 + rng() * 6, 27 + rng() * 14, 'foothill', 'north');
  }

  // --- West Range (9 major peaks, 8 saddle foothills + 2 corner bridges) ---
  // Centers strictly in x ∈ [-242, -210], z ∈ [-210, 210]
  const westCount = 9;
  const westZs: number[] = [];
  for (let i = 0; i < westCount; i++) {
    const u = i / (westCount - 1);
    const z = THREE.MathUtils.lerp(-176, 176, u) + (rng() - 0.5) * 7;
    const backRow = i % 2 === 1;
    const x = backRow ? -239 + rng() * 8 : -224 + rng() * 8;
    const height = backRow ? 64 + rng() * 22 : 50 + rng() * 18;
    const radius = backRow ? 25 + rng() * 6 : 22 + rng() * 5;
    westZs.push(z);
    pushSpec(x, z, radius, height, 'major', 'west');
  }
  for (let i = 0; i < westCount - 1; i++) {
    const z = (westZs[i] + westZs[i + 1]) * 0.5 + (rng() - 0.5) * 4;
    const x = i % 2 === 0 ? -219 - rng() * 8 : -226 - rng() * 10;
    pushSpec(x, z, 16 + rng() * 6, 25 + rng() * 14, 'foothill', 'west');
  }
  pushSpec(-230, -200, 21, 36, 'foothill', 'west');
  pushSpec(-230, 200, 21, 35, 'foothill', 'west');

  // --- South Range (10 major peaks, 9 saddle foothills) ---
  // Centers strictly in z ∈ [212, 246], x ∈ [-235, 285] (far beyond Saltmere Cove z = 73.5)
  const southCount = 10;
  const southXs: number[] = [];
  for (let i = 0; i < southCount; i++) {
    const u = i / (southCount - 1);
    const x = THREE.MathUtils.lerp(-226, 276, u) + (rng() - 0.5) * 8;
    const backRow = i % 2 === 0;
    const z = backRow ? 235 + rng() * 9 : 219 + rng() * 9;
    const height = backRow ? 66 + rng() * 20 : 52 + rng() * 18;
    const radius = backRow ? 26 + rng() * 7 : 23 + rng() * 6;
    southXs.push(x);
    pushSpec(x, z, radius, height, 'major', 'south');
  }
  for (let i = 0; i < southCount - 1; i++) {
    const x = (southXs[i] + southXs[i + 1]) * 0.5 + (rng() - 0.5) * 5;
    const z = i % 2 === 0 ? 220 + rng() * 10 : 228 + rng() * 10;
    pushSpec(x, z, 17 + rng() * 6, 26 + rng() * 15, 'foothill', 'south');
  }

  // --- East / Outer Sea Fjord Range (8 major peaks, 10 foothills / sea-stack spurs) ---
  // Centers strictly in x ∈ [286, 324], z ∈ [-225, 225]
  // Golden-sunset sea strait opens cleanly around z ≈ 6 (unblocked across z ∈ [-11.8, +23.8])
  const eastNorthZs = [-178, -132, -88, -48];
  const eastSouthZs = [60, 100, 144, 184];

  for (let i = 0; i < eastNorthZs.length; i++) {
    const z = eastNorthZs[i] + (i === eastNorthZs.length - 1 ? 0 : (rng() - 0.5) * 5);
    const isStraitHeadland = i === eastNorthZs.length - 1;
    const x = isStraitHeadland ? 302 + rng() * 14 : 296 + rng() * 24;
    const radius = isStraitHeadland ? 22 + rng() * 2 : 23 + rng() * 6;
    const height = isStraitHeadland ? 66 + rng() * 14 : 54 + rng() * 26;
    pushSpec(x, z, radius, height, 'major', 'east');
  }
  for (let i = 0; i < eastNorthZs.length - 1; i++) {
    const z = (eastNorthZs[i] + eastNorthZs[i + 1]) * 0.5 + (rng() - 0.5) * 4;
    pushSpec(296 + rng() * 20, z, 16 + rng() * 5, 25 + rng() * 13, 'foothill', 'east');
  }

  for (let i = 0; i < eastSouthZs.length; i++) {
    const z = eastSouthZs[i] + (i === 0 ? 0 : (rng() - 0.5) * 5);
    const isStraitHeadland = i === 0;
    const x = isStraitHeadland ? 302 + rng() * 14 : 296 + rng() * 24;
    const radius = isStraitHeadland ? 22 + rng() * 2 : 23 + rng() * 6;
    const height = isStraitHeadland ? 64 + rng() * 14 : 52 + rng() * 26;
    pushSpec(x, z, radius, height, 'major', 'east');
  }
  for (let i = 0; i < eastSouthZs.length - 1; i++) {
    const z = (eastSouthZs[i] + eastSouthZs[i + 1]) * 0.5 + (rng() - 0.5) * 4;
    pushSpec(296 + rng() * 20, z, 16 + rng() * 5, 25 + rng() * 13, 'foothill', 'east');
  }

  // Framing sea-stack headland spurs stepping down to the sunset strait at z = 6
  pushSpec(310, -28, 15, 28 + rng() * 6, 'foothill', 'east');
  pushSpec(310, 40, 15, 27 + rng() * 6, 'foothill', 'east');
  // NE / SE corner bridges linking East fjords into North & South ranges
  pushSpec(292, -206, 20, 36, 'foothill', 'east');
  pushSpec(292, 208, 20, 35, 'foothill', 'east');

  let majorPeakCount = 0;
  let foothillCount = 0;
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const geo = createSculptedMountainPeakGeometry(spec);
    const mat = spec.tier === 'major' ? majorPeakMat : foothillMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(spec.x, MOUNTAIN_BASE_Y, spec.z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.raycast = () => {};
    if (spec.tier === 'major') {
      mesh.name = `mountainPeak_${spec.sector}_${majorPeakCount}`;
      majorPeakCount++;
    } else {
      mesh.name = `mountainFoothill_${spec.sector}_${foothillCount}`;
      foothillCount++;
    }
    mesh.userData.isMountainPeak = true;
    mesh.userData.peakTier = spec.tier;
    mesh.userData.sector = spec.sector;
    group.add(mesh);
  }

  group.userData.majorPeakCount = majorPeakCount;
  group.userData.foothillCount = foothillCount;
  return group;
}

