import * as THREE from 'three';

export const TWILIGHT_SUN_DIR = new THREE.Vector3(18, 6.2, 10).normalize();

export interface TwilightShaderOptions {
  rimStrength?: number;
  rimPower?: number;
  shadowStrength?: number;
  celSpecular?: number;
  rimColor?: string;
  shadowColor?: string;
  sunDir?: THREE.Vector3;
  windSway?: {
    amplitude: number;
    speed: number;
    timeUniform: { value: number };
  };
}

let cachedContactShadowTex: THREE.DataTexture | null = null;
let cachedStripAoTex: THREE.DataTexture | null = null;

/**
 * Pure-JS 64x64 radial AO contact shadow DataTexture (deep twilight indigo-black,
 * smooth Gaussian falloff to zero alpha at edges). Works identically in WebGL and jsdom
 * without requiring a 2D canvas.
 */
export function getContactShadowTexture(): THREE.DataTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      const t = Math.max(0, 1 - dist);
      // Soft ambient-occlusion core fading smoothly to 0 at radius = 1
      const alpha = Math.pow(t, 1.85) * 0.92;
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 8;
      data[idx + 2] = 24;
      data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

/**
 * Pure-JS 64x64 soft rectangular edge-faded AO texture for foundation wall/building skirts.
 */
export function getFoundationStripAoTexture(): THREE.DataTexture {
  if (cachedStripAoTex) return cachedStripAoTex;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = Math.abs((y / (size - 1)) * 2 - 1);
    const fy = Math.max(0, 1 - Math.pow(ny, 2.0));
    for (let x = 0; x < size; x++) {
      const nx = Math.abs((x / (size - 1)) * 2 - 1);
      const fx = Math.max(0, 1 - Math.pow(nx, 3.2));
      const alpha = fx * fy * 0.9;
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 8;
      data[idx + 2] = 24;
      data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedStripAoTex = tex;
  return tex;
}

/**
 * Creates a grounded soft radial darkened AO contact-shadow disc mesh.
 * Marked with userData.isContactShadow = true so shadow-enable helpers skip it.
 */
export function createContactShadowDisc(
  radiusX: number,
  radiusZ = radiusX,
  opacity = 0.52,
  isFloating = false
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: isFloating ? opacity * 0.55 : opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.018;
  mesh.renderOrder = 1;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = 'contactShadow';
  mesh.userData.isContactShadow = true;
  return mesh;
}

/**
 * Patches a MeshStandardMaterial with golden-amber sunset Fresnel rim highlights,
 * cool deep indigo-violet twilight shadows, smooth semi-toon diffuse wrap,
 * 2-band painterly cel-specular highlights, and optional vertex wind sway.
 */
export function applyTwilightShader(
  mat: THREE.MeshStandardMaterial,
  opts: TwilightShaderOptions = {}
): void {
  const rimStrength = opts.rimStrength ?? 0.52;
  const rimPower = opts.rimPower ?? 2.5;
  const shadowStrength = opts.shadowStrength ?? 0.48;
  const specStrength = opts.celSpecular ?? 0.26;
  const rimColorHex = opts.rimColor ?? '#ffc46b';
  const shadowColorHex = opts.shadowColor ?? '#352b6b';
  const sunDir = (opts.sunDir ?? TWILIGHT_SUN_DIR).clone().normalize();
  const wind = opts.windSway;

  const rimColor = new THREE.Color(rimColorHex);
  const shadowColor = new THREE.Color(shadowColorHex);
  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey =
    typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }
    if (!shader || !shader.uniforms || !shader.vertexShader || !shader.fragmentShader) {
      return;
    }

    shader.uniforms.uTpSunDir = { value: sunDir };
    shader.uniforms.uTpRimColor = { value: rimColor };
    shader.uniforms.uTpShadowColor = { value: shadowColor };
    shader.uniforms.uTpRimStrength = { value: rimStrength };
    shader.uniforms.uTpRimPower = { value: rimPower };
    shader.uniforms.uTpShadowStrength = { value: shadowStrength };
    shader.uniforms.uTpSpecStrength = { value: specStrength };

    let vs = shader.vertexShader;
    if (!vs.includes('varying vec3 vTpSunViewDir;')) {
      vs = `uniform vec3 uTpSunDir;\nvarying vec3 vTpSunViewDir;\nvarying vec3 vTpUpViewDir;\n${vs}`;
    }
    if (wind) {
      shader.uniforms.uWindTime = wind.timeUniform;
      if (!vs.includes('uniform float uWindTime;')) {
        vs = `uniform float uWindTime;\n${vs}`;
      }
      vs = vs.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float _wh = max(0.0, transformed.y + 0.35);
         float _wp = position.x * 1.1 + position.z * 0.9;
         transformed.x += sin(uWindTime * ${wind.speed.toFixed(2)} + _wp) * ${wind.amplitude.toFixed(3)} * _wh;
         transformed.z += cos(uWindTime * ${(wind.speed * 0.82).toFixed(2)} + _wp * 1.3) * ${(wind.amplitude * 0.65).toFixed(3)} * _wh;`
      );
    }
    vs = vs.replace(
      '#include <worldpos_vertex>',
      `vTpSunViewDir = normalize((viewMatrix * vec4(uTpSunDir, 0.0)).xyz);
       vTpUpViewDir = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
       #include <worldpos_vertex>`
    );
    shader.vertexShader = vs;

    const fsHeader = `
      uniform vec3 uTpRimColor;
      uniform vec3 uTpShadowColor;
      uniform float uTpRimStrength;
      uniform float uTpRimPower;
      uniform float uTpShadowStrength;
      uniform float uTpSpecStrength;
      varying vec3 vTpSunViewDir;
      varying vec3 vTpUpViewDir;
    `;
    let fs = shader.fragmentShader;
    if (!fs.includes('varying vec3 vTpSunViewDir;')) {
      fs = `${fsHeader}\n${fs}`;
    }
    fs = fs.replace(
      '#include <opaque_fragment>',
      `vec3 tpViewDir = normalize(vViewPosition);
       vec3 tpNorm = normalize(normal);
       vec3 tpSunDirV = normalize(vTpSunViewDir);
       float tpFresnel = pow(1.0 - clamp(dot(tpNorm, tpViewDir), 0.0, 1.0), uTpRimPower);
       float tpSunDot = dot(tpNorm, tpSunDirV);
       float tpUpDot = clamp(dot(tpNorm, normalize(vTpUpViewDir)), 0.0, 1.0);
       // Smooth semi-toon diffuse wrap giving painterly GC/Wii terminator separation
       float tpWrap = smoothstep(-0.34, 0.42, tpSunDot);
       float tpToonMix = mix(0.84, 1.08, tpWrap);
       outgoingLight *= mix(1.0, tpToonMix, 0.45);
       // Cool deep indigo-violet twilight shadows against golden sunset key rim (lifted floor keeps masonry readable)
       float tpShadowMask = 1.0 - smoothstep(-0.42, 0.24, tpSunDot);
       vec3 tpShadowBase = max(uTpShadowColor * 2.15, vec3(0.42, 0.37, 0.66));
       vec3 tpShadowTint = mix(vec3(1.0), tpShadowBase, uTpShadowStrength * tpShadowMask);
       outgoingLight *= tpShadowTint;
       outgoingLight += uTpShadowColor * (tpShadowMask * uTpShadowStrength * 0.24 + tpFresnel * tpShadowMask * 0.28);
       // Warm golden-amber sunset Fresnel rim highlight
       float tpSunRimMask = smoothstep(-0.22, 0.72, tpSunDot) * 0.78 + 0.22 * tpUpDot;
       outgoingLight += uTpRimColor * (tpFresnel * tpSunRimMask * uTpRimStrength * 0.76);
       // 2-band painterly cel-specular highlight
       vec3 tpHalf = normalize(tpSunDirV + tpViewDir);
       float tpNdotH = max(dot(tpNorm, tpHalf), 0.0);
       float tpCelBand = (smoothstep(0.70, 0.75, tpNdotH) * 0.36 + smoothstep(0.90, 0.935, tpNdotH) * 0.64) * smoothstep(-0.08, 0.32, tpSunDot);
       outgoingLight += uTpRimColor * (tpCelBand * uTpSpecStrength * (1.0 - roughnessFactor * 0.64));
       #include <opaque_fragment>`
    );
    shader.fragmentShader = fs;
  };

  const windKey = wind ? `_w${wind.amplitude.toFixed(3)}_${wind.speed.toFixed(2)}` : '';
  const tpKey = `tp_${rimStrength.toFixed(2)}_${rimPower.toFixed(2)}_${shadowStrength.toFixed(2)}_${specStrength.toFixed(2)}_${rimColorHex}_${shadowColorHex}${windKey}`;
  mat.customProgramCacheKey = () => (prevCacheKey ? `${prevCacheKey()}_${tpKey}` : tpKey);
}
