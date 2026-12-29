import * as THREE from 'three';

/**
 * Builds a single shared soft radial-gradient dark shadow disc texture as a
 * procedural DataTexture (RGBA): transparent black at the center fading smoothly
 * to 0 alpha at the edge. Generating it in JS (instead of a 2D canvas) keeps it
 * deterministic and dependency-free on Android, iOS, iPad, Chrome, Firefox and
 * Safari. One texture is shared by every contact shadow plane.
 */
export function createContactShadowTexture(size = 64): THREE.DataTexture | null {
  try {
    const data = new Uint8Array(size * size * 4);
    const half = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Distance from center in [0,1], clamped at 1
        const dx = (x + 0.5 - half) / half;
        const dz = (y + 0.5 - half) / half;
        const d = Math.min(1, Math.sqrt(dx * dx + dz * dz));
        // Smooth radial falloff: 0.60 at center -> 0 at edge (with a soft knee)
        let alpha = 0.60 * (1 - d) * (1 - d);
        alpha *= 1 - smoothstep(0.72, 1.0, d);
        const idx = (y * size + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface ContactShadowOwner {
  getX: () => number;
  getZ: () => number;
  getGroundY: (x: number, z: number) => number;
  getVisible?: () => boolean;
}

/**
 * Manages the single shared shadow disc material and a registry of contact
 * shadow planes. Planes stay glued to their owner's X/Z and ground height
 * (+0.02) each frame. No real-time shadow maps are used, so frame rates stay
 * smooth on mobile GPUs.
 */
export class ContactShadowManager {
  public readonly texture: THREE.DataTexture | null;
  public readonly material: THREE.MeshBasicMaterial | null;
  private readonly entries: Array<{
    mesh: THREE.Mesh;
    owner: ContactShadowOwner;
    scale: number;
  }> = [];

  constructor() {
    this.texture = createContactShadowTexture();
    this.material = this.texture
      ? new THREE.MeshBasicMaterial({
          map: this.texture,
          transparent: true,
          depthWrite: false,
          // Polygon offset so the disc never z-fights with ground/deck on WebGL
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2
        })
      : null;
  }

  add(owner: ContactShadowOwner, scale: number): THREE.Mesh | null {
    if (!this.material) return null;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.material);
    // Just above the surface; no z-fighting thanks to the material-level polygon offset.
    mesh.renderOrder = 40;
    this.place(mesh, owner, scale);
    this.entries.push({ mesh, owner, scale });
    return mesh;
  }

  private place(mesh: THREE.Mesh, owner: ContactShadowOwner, scale: number): void {
    const x = owner.getX();
    const z = owner.getZ();
    mesh.position.set(x, owner.getGroundY(x, z) + 0.02, z);
    mesh.scale.set(scale, 1, scale);
    mesh.visible = owner.getVisible ? owner.getVisible() : true;
  }

  /** Number of active contact-shadow planes (useful for smoke tests / telemetry). */
  public count(): number {
    return this.entries.length;
  }

  /** Sync every shadow plane to its owner's current X/Z and ground height. Call once per frame. */
  update(): void {
    for (const e of this.entries) {
      this.place(e.mesh, e.owner, e.scale);
    }
  }

  public dispose(): void {
    for (const e of this.entries) {
      e.mesh.geometry.dispose();
    }
    this.entries.length = 0;
    this.material?.dispose();
    this.texture?.dispose();
  }
}
