import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildDawnportExpansion } from '../src/world/dawnportExpansion';
import type { DawnportExpansionContext, DawnportMaterials } from '../src/world/dawnportExpansion';
import type { ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../src/renderer/WorldCollision';
import { TerrainEdgeBlender } from '../src/renderer/terrainEdges';

function emptyTextureSet() {
  return { map: null, bumpMap: null, normalMap: null, roughnessMap: null };
}

function makeMaterials(): DawnportMaterials {
  const standard = () => new THREE.MeshStandardMaterial({ color: '#8a8a8a', roughness: 0.9 });
  return {
    stone: standard(),
    darkStone: standard(),
    timber: standard(),
    plaster: standard(),
    roof: standard(),
    deckWood: standard(),
    railWood: standard(),
    darkMetal: standard(),
    lanternGlow: standard()
  };
}

describe('Dawnport terrain-edge integration', () => {
  it('registers every avenue, pier, and residential road with the shared blender', () => {
    const scene = new THREE.Scene();
    const terrainEdges = new TerrainEdgeBlender({ scatter: false });
    const textures = {
      getRepeat: () => emptyTextureSet(),
      get: () => emptyTextureSet(),
      getWaterNormal: () => null,
      getFoliage: () => null,
      available: true,
      dispose: () => {}
    } as unknown as ProceduralTextureLibrary;

    const worldCollision = {
      addBox: () => undefined,
      addCircle: () => undefined,
      addWalkableDeck: () => undefined
    } as unknown as WorldCollisionSystem;

    const ctx: DawnportExpansionContext = {
      scene,
      worldCollision,
      textures,
      castShadowMesh: (mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
      },
      registerInteractive: () => undefined,
      addGlowHalo: () => undefined,
      getTerrainHeight: () => 0,
      materials: makeMaterials(),
      townY: 0,
      terrainEdges,
      addContactShadow: () => null,
      spawnAmbientNpc: () => undefined
    };

    buildDawnportExpansion(ctx);

    // 7 avenues/market pad + waterfront pier + residential road.
    expect(terrainEdges).toBeDefined();
    const terrain = new THREE.PlaneGeometry(400, 400, 20, 20);
    terrain.rotateX(-Math.PI / 2);
    const colors = new Float32Array(terrain.attributes.position!.count * 3);
    const grass = new THREE.Color('#648249');
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = grass.r;
      colors[i + 1] = grass.g;
      colors[i + 2] = grass.b;
    }
    terrain.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const effects = terrainEdges.finalize(scene, {
      geometry: terrain,
      sampleColor: (_x, _z, out) => out.setHex(0x648249),
      getHeight: () => 0
    });

    expect(effects.patchCount).toBe(9);
    expect(effects.featherMesh).not.toBeNull();
    expect(effects.featherMesh!.geometry.getAttribute('edgeRect')).toBeTruthy();
    expect(effects.featherMesh!.geometry.getAttribute('color')).toBeTruthy();
    expect(effects.drawCallsAdded).toBe(1);
  });
});