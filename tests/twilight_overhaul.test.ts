// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { getEnemyDef } from '../src/data/enemiesData';
import {
  createArticulatedMonster,
  createArticulatedNpc,
  createArticulatedPlayer
} from '../src/renderer/ActorModels';
import {
  PROCEDURAL_TEX_SIZE,
  createProceduralTextures
} from '../src/renderer/ProceduralTextures';
import { SceneShell, getRecommendedPixelRatio } from '../src/renderer/SceneShell';
import {
  TWILIGHT_SUN_DIR,
  applyTwilightShader,
  createContactShadowDisc,
  getContactShadowTexture,
  getFoundationStripAoTexture
} from '../src/renderer/TwilightShader';
import { createWaterMesh } from '../src/renderer/WaterShader';

function makeMock2DContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const gradient = {
    addColorStop: vi.fn()
  };
  const noop = vi.fn();
  const makeImageData = (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4)
  });
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    fillRect: noop,
    clearRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    drawImage: noop,
    putImageData: noop,
    createImageData: makeImageData,
    getImageData: (_x: number, _y: number, w: number, h: number) => makeImageData(w, h),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient
  } as unknown as CanvasRenderingContext2D;
}

describe('Twilight Overhaul: Procedural Textures & Botanical Cutouts', () => {
  it('returns null cleanly for new textures and botanicals when 2D canvas is unavailable', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      expect(PROCEDURAL_TEX_SIZE).toBe(1024);
      const textures = createProceduralTextures();
      expect(textures.available).toBe(false);
      for (const name of ['dirt', 'mossy_stone', 'cobble', 'grass', 'masonry', 'timber', 'bark', 'slate'] as const) {
        const set = textures.get(name);
        expect(set.map).toBeNull();
        expect(set.normalMap).toBeNull();
        expect(set.bumpMap).toBeNull();
        expect(set.roughnessMap).toBeNull();
      }
      for (const kind of ['wildflower', 'fern', 'grass_cluster', 'oak', 'pine', 'willow', 'yew'] as const) {
        expect(textures.getFoliage(kind)).toBeNull();
      }
      expect(() => textures.dispose()).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });

  it('generates tileable dirt, mossy_stone, and alpha-cutout botanical textures with a mocked 2D canvas', () => {
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(function (this: HTMLCanvasElement, id: string) {
        if (id === '2d') return makeMock2DContext(this);
        return null;
      });
    try {
      const textures = createProceduralTextures();
      expect(textures.available).toBe(true);

      for (const name of ['dirt', 'mossy_stone'] as const) {
        const set = textures.get(name);
        expect(set.map).toBeInstanceOf(THREE.CanvasTexture);
        expect(set.bumpMap).toBeInstanceOf(THREE.CanvasTexture);
        expect(set.normalMap).toBeInstanceOf(THREE.CanvasTexture);
        expect(set.roughnessMap).toBeInstanceOf(THREE.CanvasTexture);
        expect(set.map?.wrapS).toBe(THREE.RepeatWrapping);
        expect(set.map?.wrapT).toBe(THREE.RepeatWrapping);
        expect(set.map?.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(set.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
      }

      for (const kind of ['wildflower', 'fern', 'grass_cluster'] as const) {
        const tex = textures.getFoliage(kind);
        expect(tex).toBeInstanceOf(THREE.CanvasTexture);
        expect(tex?.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(tex?.wrapS).toBe(THREE.ClampToEdgeWrapping);
        expect(tex?.wrapT).toBe(THREE.ClampToEdgeWrapping);
      }

      expect(() => textures.dispose()).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Twilight Overhaul: TwilightShader & Contact Shadow Helpers', () => {
  it('uses normalized low golden-hour sun vector and injects semi-toon rim/shadow/specular GLSL', () => {
    expect(TWILIGHT_SUN_DIR.length()).toBeCloseTo(1, 5);
    expect(TWILIGHT_SUN_DIR.y).toBeGreaterThan(0.15);
    expect(TWILIGHT_SUN_DIR.y).toBeLessThan(0.42);

    const mat = new THREE.MeshStandardMaterial({ color: '#988b78' });
    mat.customProgramCacheKey = () => 'custom_base_key';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCustom = { value: 1.0 };
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n// base_patch'
      );
    };

    applyTwilightShader(mat, { rimStrength: 0.55, shadowStrength: 0.45, celSpecular: 0.3 });
    expect(mat.customProgramCacheKey()).toContain('custom_base_key_tp_');

    const mockShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader
    };
    mat.onBeforeCompile(mockShader as any, null as any);

    expect(mockShader.uniforms.uCustom.value).toBe(1.0);
    expect(mockShader.uniforms.uTpSunDir).toBeDefined();
    expect(mockShader.uniforms.uTpRimColor).toBeDefined();
    expect(mockShader.uniforms.uTpShadowColor).toBeDefined();
    expect(mockShader.fragmentShader).toContain('// base_patch');
    expect(mockShader.fragmentShader).toContain('tpWrap');
    expect(mockShader.fragmentShader).toContain('tpShadowTint');
    expect(mockShader.fragmentShader).toContain('tpFresnel');
    expect(mockShader.fragmentShader).toContain('tpCelBand');
    expect((mockShader.uniforms.uTpRimColor.value as THREE.Color).getHexString()).toBe('ffc46b');
    expect((mockShader.uniforms.uTpShadowColor.value as THREE.Color).getHexString()).toBe('352b6b');
    mat.dispose();
  });

  it('creates pure-JS radial AO and strip AO textures without requiring 2D canvas', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      const radial = getContactShadowTexture();
      expect(radial).toBeInstanceOf(THREE.DataTexture);
      const data = radial.image.data as Uint8Array;
      const centerAlpha = data[(32 * 64 + 32) * 4 + 3];
      const cornerAlpha = data[3];
      expect(centerAlpha).toBeGreaterThan(180);
      expect(cornerAlpha).toBe(0);

      const strip = getFoundationStripAoTexture();
      expect(strip).toBeInstanceOf(THREE.DataTexture);

      const grounded = createContactShadowDisc(0.5, 0.5, 0.52, false);
      const floating = createContactShadowDisc(0.5, 0.5, 0.52, true);
      expect(grounded.userData.isContactShadow).toBe(true);
      expect(grounded.castShadow).toBe(false);
      expect(grounded.receiveShadow).toBe(false);
      expect(grounded.position.y).toBeCloseTo(0.018, 3);
      expect((grounded.material as THREE.MeshBasicMaterial).depthWrite).toBe(false);
      expect((grounded.material as THREE.MeshBasicMaterial).polygonOffset).toBe(true);
      expect((floating.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(
        (grounded.material as THREE.MeshBasicMaterial).opacity
      );
      grounded.geometry.dispose();
      (grounded.material as THREE.Material).dispose();
      floating.geometry.dispose();
      (floating.material as THREE.Material).dispose();
    } finally {
      spy.mockRestore();
    }
  });

  it('enhances water shader with golden sun specular lobes and twilight defaults', () => {
    const water = createWaterMesh({ width: 10, depth: 10 });
    expect((water.material.uniforms.uSunColor.value as THREE.Color).getHexString()).toBe('ffbe6b');
    expect((water.material.uniforms.uTwilightColor.value as THREE.Color).getHexString()).toBe('352b6b');
    expect((water.material.uniforms.uFogColor.value as THREE.Color).getHexString()).toBe('2d2236');
    expect(water.material.fragmentShader).toContain('specSharp');
    expect(water.material.fragmentShader).toContain('specMid');
    expect(water.material.fragmentShader).toContain('sunStreak');
    water.disposeWater();
  });
});

describe('Twilight Overhaul: Actor Contact Shadows & Shader Coverage', () => {
  it('attaches radial contact shadow discs to player, NPCs, grounded monsters, and softer discs to floating monsters', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      const textures = createProceduralTextures();

      const player = createArticulatedPlayer(textures);
      const pShadow = player.root.getObjectByName('contactShadow') as THREE.Mesh;
      expect(pShadow).toBeInstanceOf(THREE.Mesh);
      expect(pShadow.userData.isContactShadow).toBe(true);
      expect(pShadow.castShadow).toBe(false);
      expect(pShadow.receiveShadow).toBe(false);
      expect(player.tunicMat.customProgramCacheKey()).toContain('tp_');
      expect(player.hoodLiningMat?.customProgramCacheKey()).toContain('tp_');

      const npc = createArticulatedNpc({ id: 'elara', name: 'Elara', robe: '#9f4f2f', trim: '#e7c9a9' }, textures);
      const nShadow = npc.root.getObjectByName('contactShadow') as THREE.Mesh;
      expect(nShadow).toBeInstanceOf(THREE.Mesh);
      expect(nShadow.userData.isContactShadow).toBe(true);

      const ratRig = createArticulatedMonster('field_rat', getEnemyDef('field_rat')!, textures);
      const wraithRig = createArticulatedMonster('frost_wraith', getEnemyDef('frost_wraith')!, textures);
      expect(wraithRig.isFloating).toBe(true);

      const rShadow = ratRig.root.getObjectByName('contactShadow') as THREE.Mesh;
      const wShadow = wraithRig.root.getObjectByName('contactShadow') as THREE.Mesh;
      expect(rShadow).toBeInstanceOf(THREE.Mesh);
      expect(wShadow).toBeInstanceOf(THREE.Mesh);
      expect((wShadow.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(
        (rShadow.material as THREE.MeshBasicMaterial).opacity
      );
      textures.dispose();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Twilight Overhaul: SceneShell Terrain Splat, Overlays Removed, AO Skirts & Botanicals', () => {
  it('sets Twilight lighting, terrain 4-sampler splat shader, removes flat road overlays, and adds AO skirts & instanced botanicals', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);

    try {
      // Lighting & fog
      expect((shell.scene.fog as THREE.FogExp2).color.getHexString()).toBe('2d2236');
      let hemi: THREE.HemisphereLight | null = null;
      let dirSun: THREE.DirectionalLight | null = null;
      shell.scene.traverse((obj) => {
        if (obj instanceof THREE.HemisphereLight) hemi = obj;
        if (obj instanceof THREE.DirectionalLight && obj.castShadow) dirSun = obj;
      });
      expect(hemi).not.toBeNull();
      expect(hemi!.groundColor.getHexString()).toBe('2a2045');
      expect(dirSun).not.toBeNull();
      expect(dirSun!.color.getHexString()).toBe('ffbe6b');
      expect(dirSun!.shadow.mapSize.x).toBe(2048);
      expect(dirSun!.shadow.mapSize.y).toBe(2048);

      // Terrain splat shader contract
      const terrain = shell.scene.getObjectByName('terrain') as THREE.Mesh;
      expect(terrain).toBeInstanceOf(THREE.Mesh);
      const tMat = terrain.material as THREE.MeshStandardMaterial;
      expect(tMat.map).toBeNull();
      expect(tMat.normalMap).toBeNull();
      expect(tMat.bumpMap).toBeNull();
      expect(tMat.roughnessMap).toBeNull();
      expect(tMat.customProgramCacheKey()).toContain('tp_terrain_splat_v1');
      expect(tMat.customProgramCacheKey()).toContain('_tp_');

      const splatUniforms = tMat.userData.splatUniforms as Record<string, { value: THREE.Texture }>;
      expect(Object.keys(splatUniforms).sort()).toEqual([
        'uSplatCobble',
        'uSplatDirt',
        'uSplatGrass',
        'uSplatMossStone'
      ]);
      for (const key of Object.keys(splatUniforms)) {
        expect(splatUniforms[key].value).toBeInstanceOf(THREE.Texture);
      }

      const mockShader = {
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader
      };
      tMat.onBeforeCompile(mockShader as any, null as any);
      expect(mockShader.vertexShader).toContain('varying vec3 vSplatWorldPos;');
      expect(mockShader.fragmentShader).toContain('uniform sampler2D uSplatCobble;');
      expect(mockShader.fragmentShader).toContain('uniform sampler2D uSplatDirt;');
      expect(mockShader.fragmentShader).toContain('uniform sampler2D uSplatMossStone;');
      expect(mockShader.fragmentShader).toContain('uniform sampler2D uSplatGrass;');
      expect(mockShader.fragmentShader).not.toContain('vMapUv');
      expect(mockShader.fragmentShader).toContain('foundationAo');
      expect(mockShader.fragmentShader).toContain('tpFbm');
      expect(mockShader.fragmentShader).toContain('tpCelBand');

      // Verify exact count of extra sampler2D uniforms stays <= 4
      const samplerMatches = mockShader.fragmentShader.match(/uniform\s+sampler2D\s+uSplat\w+/g) ?? [];
      expect(samplerMatches.length).toBe(4);

      // Verify no flat rectangular/cylindrical road overlay boxes remain
      const flatRoadOverlays: THREE.Mesh[] = [];
      let aoSkirtCount = 0;
      const tmpBox = new THREE.Box3();
      const tmpSize = new THREE.Vector3();
      shell.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.userData.isAoSkirt) {
            aoSkirtCount++;
            expect(obj.castShadow).toBe(false);
            expect(obj.receiveShadow).toBe(false);
            return;
          }
          if (obj.name === 'terrain') return;
          if (obj.geometry instanceof THREE.BoxGeometry || obj.geometry instanceof THREE.CylinderGeometry) {
            obj.updateWorldMatrix(true, false);
            tmpBox.setFromObject(obj);
            tmpBox.getSize(tmpSize);
            const isPaperThin = tmpSize.y > 0 && tmpSize.y < 0.12;
            const isSlab = tmpSize.x > 1.8 && tmpSize.z > 1.8 && Math.max(tmpSize.x, tmpSize.z) > 3.2;
            if (isPaperThin && isSlab && tmpBox.min.y > -0.1 && tmpBox.min.y < 0.2) {
              flatRoadOverlays.push(obj);
            }
          }
        }
      });
      expect(flatRoadOverlays.length).toBe(0);
      expect(aoSkirtCount).toBeGreaterThanOrEqual(50);

      // Verify instanced botanical clusters exist, have dense counts & keep central plaza clear
      const grassClusters = shell.scene.getObjectByName('instancedGrassClusters') as THREE.InstancedMesh;
      const ferns = shell.scene.getObjectByName('instancedFerns') as THREE.InstancedMesh;
      const wildflowers = shell.scene.getObjectByName('instancedWildflowers') as THREE.InstancedMesh;
      const bladeGrass = shell.scene.getObjectByName('instancedGrass') as THREE.InstancedMesh;
      for (const inst of [grassClusters, ferns, wildflowers, bladeGrass]) {
        expect(inst).toBeInstanceOf(THREE.InstancedMesh);
        expect(inst.count).toBeGreaterThan(200);
        const mat = inst.material as THREE.MeshStandardMaterial;
        expect(mat.customProgramCacheKey()).toContain('_w');
      }

      const m = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      for (const inst of [grassClusters, ferns, wildflowers]) {
        const mat = inst.material as THREE.MeshStandardMaterial;
        expect(mat.side).toBe(THREE.FrontSide);
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, m);
          pos.setFromMatrixPosition(m);
          expect(Math.hypot(pos.x, pos.z)).toBeGreaterThanOrEqual(4.55);
          const inPastureCobble = pos.x > 7.2 && pos.x < 19.9 && pos.z > -13.7 && pos.z < -1.9;
          expect(inPastureCobble).toBe(false);
        }
      }
      // Sky dome fog seam uniform matches scene fog
      let skyDomeMat: THREE.ShaderMaterial | null = null;
      shell.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.renderOrder === -10) {
          skyDomeMat = obj.material as THREE.ShaderMaterial;
        }
      });
      expect(skyDomeMat).not.toBeNull();
      expect((skyDomeMat!.uniforms.uFogColor.value as THREE.Color).getHexString()).toBe('2d2236');
      expect(skyDomeMat!.fragmentShader).toContain('seamBlend');
    } finally {
      shell.dispose();
      container.remove();
      spy.mockRestore();
    }
  });
});

describe('Twilight Overhaul: Mobile DPR, Half-Res Bloom & iOS WebGL Context Recovery', () => {
  it('caps pixel ratio to 1.5 on coarse-pointer/mobile devices and 2 on desktop', () => {
    const origDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
    const origMatchMedia = window.matchMedia;
    const origMaxTouch = Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');

    try {
      Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
      window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as typeof window.matchMedia;
      expect(getRecommendedPixelRatio()).toBe(2);

      window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;
      expect(getRecommendedPixelRatio()).toBe(1.5);

      Object.defineProperty(window, 'devicePixelRatio', { value: 1.25, configurable: true });
      expect(getRecommendedPixelRatio()).toBe(1.25);
    } finally {
      if (origDpr) Object.defineProperty(window, 'devicePixelRatio', origDpr);
      window.matchMedia = origMatchMedia;
      if (origMaxTouch) Object.defineProperty(navigator, 'maxTouchPoints', origMaxTouch);
    }
  });

  it('handles webglcontextlost/webglcontextrestored, half-res bloom, listener cleanup, and composer fallback', async () => {
    vi.resetModules();

    const rendererCalls = {
      setPixelRatio: [] as number[],
      setSize: [] as Array<[number, number, boolean?]>,
      render: 0,
      dispose: 0
    };
    const composerInstances: Array<{
      setPixelRatio: ReturnType<typeof vi.fn>;
      setSize: ReturnType<typeof vi.fn>;
      addPass: ReturnType<typeof vi.fn>;
      render: ReturnType<typeof vi.fn>;
      dispose: ReturnType<typeof vi.fn>;
    }> = [];
    const bloomInstances: Array<{
      initWidth: number;
      initHeight: number;
      setSize: ReturnType<typeof vi.fn>;
    }> = [];
    let shouldFailComposer = false;
    let lastRendererInstance: { shadowMap: { enabled: boolean; type: number; needsUpdate: boolean }; domElement: HTMLCanvasElement } | null = null;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const fakeWebGL = {
      getParameter: vi.fn(),
      getExtension: vi.fn(),
      createShader: vi.fn()
    };

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(function (this: HTMLCanvasElement, id: string) {
        if (id === 'webgl' || id === 'experimental-webgl' || id === 'webgl2') {
          return fakeWebGL as unknown as RenderingContext;
        }
        return null;
      });

    vi.doMock('three', async () => {
      const actual = await vi.importActual<typeof import('three')>('three');
      class MockWebGLRenderer {
        public domElement = document.createElement('canvas');
        public toneMapping = 0;
        public toneMappingExposure = 1;
        public shadowMap = { enabled: false, type: 0, needsUpdate: false };
        constructor() {
          lastRendererInstance = this;
        }
        public setPixelRatio(pr: number) {
          rendererCalls.setPixelRatio.push(pr);
        }
        public setSize(w: number, h: number, updateStyle?: boolean) {
          rendererCalls.setSize.push([w, h, updateStyle]);
        }
        public render() {
          rendererCalls.render++;
        }
        public dispose() {
          rendererCalls.dispose++;
        }
      }
      return {
        ...actual,
        WebGLRenderer: MockWebGLRenderer
      };
    });

    vi.doMock('three/examples/jsm/postprocessing/EffectComposer.js', () => {
      class MockEffectComposer {
        public setPixelRatio = vi.fn();
        public setSize = vi.fn();
        public addPass = vi.fn((pass: { setSize?: (w: number, h: number) => void }) => {
          // Mirror real EffectComposer.addPass calling pass.setSize at full resolution
          pass?.setSize?.(844, 390);
        });
        public render = vi.fn();
        public dispose = vi.fn();
        constructor() {
          if (shouldFailComposer) {
            throw new Error('composer unavailable');
          }
          composerInstances.push(this);
        }
      }
      return { EffectComposer: MockEffectComposer };
    });

    vi.doMock('three/examples/jsm/postprocessing/UnrealBloomPass.js', () => {
      class MockUnrealBloomPass {
        public initWidth: number;
        public initHeight: number;
        public setSize = vi.fn();
        constructor(res: { x: number; y: number }) {
          this.initWidth = res.x;
          this.initHeight = res.y;
          bloomInstances.push(this);
        }
      }
      return { UnrealBloomPass: MockUnrealBloomPass };
    });

    vi.doMock('three/examples/jsm/postprocessing/RenderPass.js', () => ({
      RenderPass: class MockRenderPass {}
    }));
    vi.doMock('three/examples/jsm/postprocessing/OutputPass.js', () => ({
      OutputPass: class MockOutputPass {}
    }));
    vi.doMock('three/examples/jsm/postprocessing/ShaderPass.js', () => ({
      ShaderPass: class MockShaderPass {
        public uniforms = { uOffset: { value: 0 }, uDarkness: { value: 0 } };
      }
    }));

    const { SceneShell: MockedSceneShell } = await import('../src/renderer/SceneShell');
    const container = document.createElement('div');
    let cw = 844;
    let ch = 390;
    Object.defineProperty(container, 'clientWidth', { get: () => cw, configurable: true });
    Object.defineProperty(container, 'clientHeight', { get: () => ch, configurable: true });
    document.body.appendChild(container);

    const shell = new MockedSceneShell(container);
    const canvas = shell.getDomElement() as HTMLCanvasElement;
    const removeListenerSpy = vi.spyOn(canvas, 'removeEventListener');

    try {
      expect(shell.hasWebGL).toBe(true);
      expect(composerInstances.length).toBe(1);
      expect(bloomInstances.length).toBe(1);
      expect(bloomInstances[0].initWidth).toBe(422);
      expect(bloomInstances[0].initHeight).toBe(195);
      // Half-res re-applied after EffectComposer.addPass overwrote it to 844x390
      expect(bloomInstances[0].setSize).toHaveBeenLastCalledWith(422, 195);

      // Resize updates bloom to half of new dimensions
      cw = 1001;
      ch = 501;
      shell.resize();
      expect(bloomInstances[0].setSize).toHaveBeenLastCalledWith(500, 250);
      expect(composerInstances[0].setSize).toHaveBeenLastCalledWith(1001, 501);

      // Normal frame renders via composer
      shell.render(16);
      expect(composerInstances[0].render).toHaveBeenCalledTimes(1);

      // Simulate webglcontextlost
      const lostEvent = new Event('webglcontextlost', { cancelable: true });
      canvas.dispatchEvent(lostEvent);
      expect(lostEvent.defaultPrevented).toBe(true);
      expect(composerInstances[0].dispose).toHaveBeenCalledTimes(1);

      // render() while lost must be a safe no-op
      expect(() => shell.render(16)).not.toThrow();
      expect(composerInstances[0].render).toHaveBeenCalledTimes(1);
      expect(rendererCalls.render).toBe(0);

      // Simulate webglcontextrestored
      lastRendererInstance!.shadowMap.needsUpdate = false;
      expect(() => canvas.dispatchEvent(new Event('webglcontextrestored'))).not.toThrow();
      expect(lastRendererInstance!.shadowMap.needsUpdate).toBe(true);
      expect(composerInstances.length).toBe(2);
      expect(bloomInstances.length).toBe(2);
      expect(bloomInstances[1].initWidth).toBe(500);
      expect(bloomInstances[1].initHeight).toBe(250);

      // render() resumes cleanly through restored composer
      shell.render(16);
      expect(composerInstances[1].render).toHaveBeenCalledTimes(1);

      // Fallback to direct renderer.render when composer init fails on restore
      shouldFailComposer = true;
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
      expect(() => canvas.dispatchEvent(new Event('webglcontextrestored'))).not.toThrow();
      expect(composerInstances.length).toBe(2);
      shell.render(16);
      expect(rendererCalls.render).toBe(1);

      // dispose() removes both WebGL context listeners cleanly
      shell.dispose();
      const removedEvents = removeListenerSpy.mock.calls.map((c) => c[0]);
      expect(removedEvents).toContain('webglcontextlost');
      expect(removedEvents).toContain('webglcontextrestored');
    } finally {
      removeListenerSpy.mockRestore();
      container.remove();
      getContextSpy.mockRestore();
      HTMLCanvasElement.prototype.getContext = origGetContext;
      vi.doUnmock('three');
      vi.doUnmock('three/examples/jsm/postprocessing/EffectComposer.js');
      vi.doUnmock('three/examples/jsm/postprocessing/UnrealBloomPass.js');
      vi.doUnmock('three/examples/jsm/postprocessing/RenderPass.js');
      vi.doUnmock('three/examples/jsm/postprocessing/OutputPass.js');
      vi.doUnmock('three/examples/jsm/postprocessing/ShaderPass.js');
      vi.resetModules();
    }
  });
});
