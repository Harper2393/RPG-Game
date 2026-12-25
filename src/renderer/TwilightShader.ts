import * as THREE from 'three';

export const TWILIGHT_SUN_DIR = new THREE.Vector3(16, 8.8, 9).normalize();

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

/**
 * Patches a MeshStandardMaterial with golden-amber sunset rim highlights,
 * cool twilight-indigo shadow falloff, subtle cel-shaded specular bands,
 * and optional vertex wind sway.
 */
export function applyTwilightShader(
  mat: THREE.MeshStandardMaterial,
  opts: TwilightShaderOptions = {}
): void {
  const rimStrength = opts.rimStrength ?? 0.48;
  const rimPower = opts.rimPower ?? 2.6;
  const shadowStrength = opts.shadowStrength ?? 0.44;
  const specStrength = opts.celSpecular ?? 0.24;
  const rimColorHex = opts.rimColor ?? '#ffc266';
  const shadowColorHex = opts.shadowColor ?? '#433a84';
  const sunDir = (opts.sunDir ?? TWILIGHT_SUN_DIR).clone().normalize();
  const wind = opts.windSway;

  const rimColor = new THREE.Color(rimColorHex);
  const shadowColor = new THREE.Color(shadowColorHex);
  const prevCompile = mat.onBeforeCompile;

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

    let vs = `uniform vec3 uTpSunDir;\nvarying vec3 vTpSunViewDir;\nvarying vec3 vTpUpViewDir;\n${shader.vertexShader}`;
    if (wind) {
      shader.uniforms.uWindTime = wind.timeUniform;
      vs = `uniform float uWindTime;\n${vs}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float _wh = max(0.0, transformed.y + 0.4);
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
    shader.fragmentShader = `${fsHeader}\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `vec3 tpViewDir = normalize(vViewPosition);
       vec3 tpNorm = normalize(normal);
       vec3 tpSunDirV = normalize(vTpSunViewDir);
       float tpFresnel = pow(1.0 - clamp(dot(tpNorm, tpViewDir), 0.0, 1.0), uTpRimPower);
       float tpSunDot = dot(tpNorm, tpSunDirV);
       float tpUpDot = clamp(dot(tpNorm, normalize(vTpUpViewDir)), 0.0, 1.0);
       float tpSunRimMask = smoothstep(-0.25, 0.75, tpSunDot) * 0.75 + 0.25 * tpUpDot;
       float tpShadowMask = 1.0 - smoothstep(-0.45, 0.28, tpSunDot);
       vec3 tpShadowTint = mix(vec3(1.0), uTpShadowColor * 1.48, uTpShadowStrength * tpShadowMask);
       outgoingLight *= tpShadowTint;
       outgoingLight += uTpShadowColor * (tpShadowMask * uTpShadowStrength * 0.08 + tpFresnel * tpShadowMask * 0.14);
       outgoingLight += uTpRimColor * (tpFresnel * tpSunRimMask * uTpRimStrength * 0.68);
       vec3 tpHalf = normalize(tpSunDirV + tpViewDir);
       float tpNdotH = max(dot(tpNorm, tpHalf), 0.0);
       float tpCelBand = (smoothstep(0.74, 0.78, tpNdotH) * 0.38 + smoothstep(0.92, 0.945, tpNdotH) * 0.62) * smoothstep(-0.05, 0.35, tpSunDot);
       outgoingLight += uTpRimColor * (tpCelBand * uTpSpecStrength * (1.0 - roughnessFactor * 0.68));
       #include <opaque_fragment>`
    );
  };

  const windKey = wind ? `_w${wind.amplitude.toFixed(3)}_${wind.speed.toFixed(2)}` : '';
  mat.customProgramCacheKey = () =>
    `tp_${rimStrength.toFixed(2)}_${rimPower.toFixed(2)}_${shadowStrength.toFixed(2)}_${specStrength.toFixed(2)}_${rimColorHex}_${shadowColorHex}${windKey}`;
}
