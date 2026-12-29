import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TerrainEdgeBlender } from '../src/renderer/terrainEdges';

function makeTerrain(segments = 20): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(40, 40, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const colors = new Float32Array(geo.attributes.position!.count * 3);
  const grass = new THREE.Color('#648249');
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = grass.r;
    colors[i + 1] = grass.g;
    colors[i + 2] = grass.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function colorDistance(a: THREE.Color, b: THREE.Color): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function vertexAt(geo: THREE.BufferGeometry, x: number, z: number): THREE.Color {
  const pos = geo.attributes.position!;
  const color = geo.attributes.color!;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i) - x, pos.getZ(i) - z);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return new THREE.Color(color.getX(best), color.getY(best), color.getZ(best));
}

describe('TerrainEdgeBlender', () => {
  it('builds one merged feathered feather mesh with required render flags and attributes', () => {
    const terrain = makeTerrain();
    const scene = new THREE.Scene();
    const blender = new TerrainEdgeBlender({ scatter: false });
    blender.addPatch({
      id: 'test_cobble',
      minX: -5,
      maxX: 5,
      minZ: -5,
      maxZ: 5,
      y: 0.05,
      kind: 'cobble',
      overlayColor: '#d8c9b4',
      feather: 2
    });

    const effects = blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    expect(effects.patchCount).toBe(1);
    expect(effects.featherMesh).not.toBeNull();
    expect(effects.tuftMesh).toBeNull();
    expect(effects.pebbleMesh).toBeNull();
    expect(effects.drawCallsAdded).toBe(1);

    const mesh = effects.featherMesh!;
    const material = mesh.material as THREE.MeshStandardMaterial;
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.polygonOffset).toBe(true);
    expect(material.vertexColors).toBe(true);

    const geo = mesh.geometry as THREE.BufferGeometry;
    expect(geo.getAttribute('position')).toBeTruthy();
    expect(geo.getAttribute('color')).toBeTruthy();
    expect(geo.getAttribute('edgeRect')).toBeTruthy();
    expect(geo.getAttribute('edgeCenter')).toBeTruthy();
    expect(geo.getAttribute('edgeRadius')).toBeTruthy();
    expect(geo.getAttribute('edgeMode')).toBeTruthy();
    expect(geo.getAttribute('edgeFeather')).toBeTruthy();
    expect(geo.index).toBeTruthy();
    expect(geo.boundingSphere).not.toBeNull();
  });

  it('splats terrain vertex colors toward overlays near borders and leaves distant terrain alone', () => {
    const terrain = makeTerrain();
    const scene = new THREE.Scene();
    const blender = new TerrainEdgeBlender({ scatter: false, splatStrength: 0.8, noiseAmount: 0.2 });
    blender.addPatch({
      id: 'test_cobble_splat',
      minX: -5,
      maxX: 5,
      minZ: -5,
      maxZ: 5,
      y: 0.05,
      kind: 'cobble',
      overlayColor: '#d8c9b4',
      feather: 2
    });

    blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    const cobble = new THREE.Color('#d8c9b4');
    const grass = new THREE.Color('#648249');

    const inside = vertexAt(terrain, 0, 0);
    expect(colorDistance(inside, cobble)).toBeLessThan(colorDistance(inside, grass));

    const nearEdge = vertexAt(terrain, 6, 0);
    expect(colorDistance(nearEdge, cobble)).toBeLessThan(colorDistance(nearEdge, grass));

    const far = vertexAt(terrain, 18, 18);
    expect(colorDistance(far, grass)).toBeLessThan(1e-6);
  });

  it('creates instanced grass/pebble scatter with flat draw-call overhead', () => {
    const terrain = makeTerrain();
    const scene = new THREE.Scene();
    const blender = new TerrainEdgeBlender({
      scatterTufts: 200,
      scatterPebbles: 120
    });
    blender.addPatch({
      id: 'test_wood',
      minX: -4,
      maxX: 4,
      minZ: -4,
      maxZ: 4,
      y: 0.3,
      kind: 'wood',
      overlayColor: '#7a5434',
      feather: 1.8,
      skirtAtOverlayTop: true
    });
    blender.addPatch({
      id: 'test_disc',
      isDisc: true,
      centerX: 12,
      centerZ: 12,
      radius: 3,
      minX: 9,
      maxX: 15,
      minZ: 9,
      maxZ: 15,
      y: 0.05,
      kind: 'cobble',
      overlayColor: '#d8c9b4',
      feather: 2
    });

    const effects = blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    expect(effects.featherMesh).not.toBeNull();
    expect(effects.tuftMesh).not.toBeNull();
    expect(effects.pebbleMesh).not.toBeNull();
    expect(effects.tuftMesh!.count).toBeGreaterThan(0);
    expect(effects.pebbleMesh!.count).toBeGreaterThan(0);
    expect(effects.tuftMesh!.count).toBeLessThanOrEqual(200);
    expect(effects.pebbleMesh!.count).toBeLessThanOrEqual(120);
    expect(effects.drawCallsAdded).toBe(3);
    expect(effects.tuftMesh!.instanceMatrix.count).toBe(200);
    expect(effects.pebbleMesh!.instanceMatrix.count).toBe(120);
  });

  it('injects the edge alpha shader with noise, per-patch bounds, and alpha multiply', () => {
    const terrain = makeTerrain();
    const scene = new THREE.Scene();
    const blender = new TerrainEdgeBlender({ scatter: false, noiseAmount: 1.2, noiseScale: 0.25 });
    blender.addPatch({
      id: 'test_shader',
      minX: 0,
      maxX: 4,
      minZ: 0,
      maxZ: 4,
      y: 0.1,
      kind: 'cobble',
      overlayColor: '#ffffff',
      feather: 2
    });
    const effects = blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    const material = effects.featherMesh!.material as THREE.MeshStandardMaterial;
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: `#include <common>
void main() {
  #include <project_vertex>
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `#include <common>
void main() {
  gl_FragColor = vec4( outgoingLight, diffuseColor.a );
}`
    };

    (material as unknown as { onBeforeCompile: (s: typeof shader) => void }).onBeforeCompile(
      shader
    );

    expect(shader.vertexShader).toContain('attribute vec4 edgeRect');
    expect(shader.vertexShader).toContain('vEdgeFeather = edgeFeather');
    expect(shader.fragmentShader).toContain('uniform sampler2D uEdgeNoise');
    expect(shader.fragmentShader).toContain('terrainEdgeAlpha');
    expect(shader.fragmentShader).toContain('texture2D(uEdgeNoise, edgeXZ * uEdgeNoiseScale)');
    expect(shader.fragmentShader).toContain('diffuseColor.a * edgeAlpha');
    expect(shader.uniforms.uEdgeNoise?.value).toBeDefined();
    expect(shader.uniforms.uEdgeNoiseScale?.value).toBe(0.25);
    expect(shader.uniforms.uEdgeNoiseAmount?.value).toBe(1.2);
  });

  it('rejects patches and finalize after the build is complete', () => {
    const terrain = makeTerrain(8);
    const scene = new THREE.Scene();
    const blender = new TerrainEdgeBlender({ scatter: false });
    blender.addPatch({
      id: 'test_small',
      minX: 0,
      maxX: 1,
      minZ: 0,
      maxZ: 1,
      y: 0.1,
      kind: 'cobble',
      overlayColor: '#ffffff',
      feather: 1
    });
    blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    expect(() => blender.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    })).toThrow(/twice/);

    expect(() =>
      blender.addPatch({
        id: 'too_late',
        minX: 0,
        maxX: 1,
        minZ: 0,
        maxZ: 1,
        y: 0.1,
        kind: 'cobble',
        overlayColor: '#ffffff',
        feather: 1
      })
    ).toThrow(/after finalize/);
  });
});