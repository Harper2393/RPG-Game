import * as THREE from 'three';

export interface WaterOptions {
  width?: number;
  depth?: number;
  segments?: number;
  deepColor?: string;
  shallowColor?: string;
  foamColor?: string;
  sunColor?: string;
  twilightColor?: string;
  fogColor?: string;
  fogDensity?: number;
  sunDirection?: THREE.Vector3;
  normalMap?: THREE.Texture | null;
  isOcean?: boolean;
}

let defaultFlatNormalTexture: THREE.DataTexture | null = null;
function getDefaultFlatNormal(): THREE.DataTexture {
  if (!defaultFlatNormalTexture) {
    const data = new Uint8Array([128, 128, 255, 255]);
    defaultFlatNormalTexture = new THREE.DataTexture(data, 1, 1);
    defaultFlatNormalTexture.needsUpdate = true;
  }
  return defaultFlatNormalTexture;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying float vElevation;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  varying float vFogDepth;

  void main() {
    vec3 pos = position;
    vUv = uv;

    // Multi-frequency sinusoidal wave displacement
    float w1 = sin(pos.x * 1.45 + uTime * 2.0) * 0.05;
    float w2 = cos(pos.z * 1.85 + uTime * 1.65) * 0.04;
    float w3 = sin((pos.x + pos.z) * 2.4 + uTime * 2.4) * 0.022;
    float w4 = cos((pos.x - pos.z * 1.2) * 3.1 - uTime * 1.4) * 0.012;
    float elevation = w1 + w2 + w3 + w4;
    pos.y += elevation;

    // Analytical normal via partial derivatives
    float ddx =
      1.45 * cos(pos.x * 1.45 + uTime * 2.0) * 0.05 +
      2.4 * cos((pos.x + pos.z) * 2.4 + uTime * 2.4) * 0.022 -
      3.1 * sin((pos.x - pos.z * 1.2) * 3.1 - uTime * 1.4) * 0.012;
    float ddz =
      -1.85 * sin(pos.z * 1.85 + uTime * 1.65) * 0.04 +
      2.4 * cos((pos.x + pos.z) * 2.4 + uTime * 2.4) * 0.022 +
      3.72 * sin((pos.x - pos.z * 1.2) * 3.1 - uTime * 1.4) * 0.012;
    vec3 calcNormal = normalize(vec3(-ddx, 1.0, -ddz));

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPosition = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * calcNormal);
    vElevation = elevation;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vViewPosition = -mvPosition.xyz;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uTwilightColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uTime;
  uniform sampler2D uNormalMap;
  uniform float uHasNormalMap;
  uniform float uIsOcean;

  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying float vElevation;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  varying float vFogDepth;

  void main() {
    vec3 norm = normalize(vNormal);
    if (uHasNormalMap > 0.5) {
      vec2 uv1 = vUv * (uIsOcean > 0.5 ? 12.0 : 3.0) + vec2(uTime * 0.032, uTime * 0.021);
      vec2 uv2 = vUv * (uIsOcean > 0.5 ? 18.0 : 4.4) - vec2(uTime * 0.027, -uTime * 0.038);
      vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
      vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
      vec3 micro = normalize(n1 + n2);
      norm = normalize(vec3(norm.x + micro.x * 0.36, norm.y, norm.z + micro.y * 0.36));
    }
    vec3 viewDir = normalize(vViewPosition);
    vec3 sunDir = normalize(uSunDirection);

    // Organic elliptical radial shoreline mask for pond, or northern beach edge for ocean
    float radial = uIsOcean > 0.5
      ? clamp(1.0 - smoothstep(0.0, 0.24, 1.0 - vUv.y), 0.0, 1.0)
      : length((vUv - 0.5) * 2.0);
    float shoreFactor = uIsOcean > 0.5
      ? clamp(1.0 - smoothstep(0.0, 0.28, 1.0 - vUv.y), 0.0, 1.0)
      : smoothstep(0.42, 0.96, radial);

    // Depth-based color gradient (shallower near borders and wave crests)
    float depthMix = clamp(smoothstep(-0.08, 0.08, vElevation) * 0.62 + shoreFactor * 0.58, 0.0, 1.0);
    vec3 waterColor = mix(uDeepColor, uShallowColor, depthMix);

    // 3-layer rotated shimmering caustic web modulated by animated surface normals
    vec2 wp = vWorldPosition.xz + norm.xz * 0.45;
    float wA = 1.0 - abs(sin(wp.x * 3.4 + wp.y * 1.1 + uTime * 1.35) * cos(wp.y * 3.8 - wp.x * 0.9 - uTime * 1.1));
    vec2 wp2 = vec2(wp.x * 0.71 - wp.y * 0.71, wp.x * 0.71 + wp.y * 0.71);
    float wB = 1.0 - abs(sin(wp2.x * 4.9 - uTime * 1.6) * cos(wp2.y * 4.5 + uTime * 1.3));
    vec2 wp3 = vec2(wp.x * 0.86 + wp.y * 0.5, -wp.x * 0.5 + wp.y * 0.86);
    float wC = 1.0 - abs(sin(wp3.x * 6.4 + uTime * 1.95) * sin(wp3.y * 5.8 - uTime * 1.45));
    float causticWeb = (pow(clamp(wA, 0.0, 1.0), 3.8) * 0.44 +
                        pow(clamp(wB, 0.0, 1.0), 3.8) * 0.36 +
                        pow(clamp(wC, 0.0, 1.0), 3.8) * 0.28);
    waterColor += mix(uShallowColor, uFoamColor, 0.38) * causticWeb * (0.14 + shoreFactor * 0.1);

    // Directional twilight sky & focused molten sunset horizon reflection weighted by Fresnel
    float fresnel = pow(1.0 - max(dot(norm, viewDir), 0.0), 3.0);
    vec3 reflDir = reflect(-viewDir, norm);
    float reflElev = clamp(reflDir.y, 0.0, 1.0);
    vec3 skyIndigo = uTwilightColor * 0.58;
    vec3 skyAmethyst = mix(uTwilightColor * 0.82, uShallowColor * 0.65, 0.28);
    vec3 reflSky = mix(skyAmethyst, skyIndigo, smoothstep(0.08, 0.72, reflElev));
    float sunStreak = pow(max(0.0, dot(normalize(vec3(reflDir.x, max(0.03, reflDir.y), reflDir.z)), sunDir)), 14.0);
    vec3 horizonGlow = uSunColor * (pow(1.0 - reflElev, 3.2) * 0.18 + sunStreak * 0.85);
    waterColor = mix(waterColor, reflSky + horizonGlow, clamp(fresnel * 0.46, 0.0, 0.58));

    // Focused golden-hour Blinn-Phong sun specular track (crisp glints trigger soft bloom without milky wash)
    vec3 halfVec = normalize(sunDir + viewDir);
    float specAngle = max(dot(norm, halfVec), 0.0);
    float specSharp = pow(specAngle, 96.0);
    float specMid = pow(specAngle, 28.0);
    float specBroad = pow(specAngle, 12.0);
    vec3 specular = uSunColor * (specSharp * 1.9 + specMid * 0.28 + specBroad * 0.04);

    // Wave-crest foam + gentle animated elliptical shoreline foam ring
    float crestFoam = smoothstep(0.045, 0.105, vElevation) * 0.55;
    float angle = atan(vUv.y - 0.5, vUv.x - 0.5);
    float wavePulse = 0.045 * sin(uTime * 2.1 + angle * 5.0);
    float shoreRing = smoothstep(0.76 + wavePulse, 0.90 + wavePulse, radial) *
                      (1.0 - smoothstep(0.95, 1.0, radial));
    float innerRipple = smoothstep(0.62 + wavePulse * 0.6, 0.67 + wavePulse * 0.6, radial) *
                        (1.0 - smoothstep(0.67 + wavePulse * 0.6, 0.72 + wavePulse * 0.6, radial));
    float foamMix = clamp(crestFoam + shoreRing * 0.78 + innerRipple * 0.24, 0.0, 1.0);
    waterColor = mix(waterColor, uFoamColor, foamMix * 0.7);

    vec3 finalColor = waterColor + specular;

    // Exact THREE.FogExp2 exponential distance fog integration
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    finalColor = mix(finalColor, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float edgeFade = uIsOcean > 0.5 ? 1.0 : (1.0 - smoothstep(0.88, 1.0, radial));
    float alpha = mix(0.9, 0.0, 1.0 - edgeFade);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export class WaterMesh extends THREE.Mesh {
  public override material: THREE.ShaderMaterial;
  private readonly defaultSunDir = new THREE.Vector3(18, 6.2, 10).normalize();

  constructor(options: WaterOptions = {}) {
    const width = options.width ?? 6.0;
    const depth = options.depth ?? 5.0;
    const segments = options.segments ?? 32;

    const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const defaultSunDir = new THREE.Vector3(18, 6.2, 10).normalize();
    const resolvedSunDir = (options.sunDirection ?? defaultSunDir).clone().normalize();

    const material = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(options.deepColor ?? '#103b57') },
        uShallowColor: { value: new THREE.Color(options.shallowColor ?? '#22d3ee') },
        uFoamColor: { value: new THREE.Color(options.foamColor ?? '#d4f1f4') },
        uSunColor: { value: new THREE.Color(options.sunColor ?? '#ffbe6b') },
        uTwilightColor: { value: new THREE.Color(options.twilightColor ?? '#352b6b') },
        uFogColor: { value: new THREE.Color(options.fogColor ?? '#2d2236') },
        uFogDensity: { value: options.fogDensity ?? 0.0175 },
        uSunDirection: { value: resolvedSunDir },
        uNormalMap: { value: options.normalMap ?? getDefaultFlatNormal() },
        uHasNormalMap: { value: options.normalMap ? 1.0 : 0.0 },
        uIsOcean: { value: options.isOcean ? 1.0 : 0.0 }
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true
    });

    super(geometry, material);
    this.material = material;
  }

  public getDefaultSunDirection(): THREE.Vector3 {
    return this.defaultSunDir.clone();
  }

  public update(deltaSeconds: number): void {
    if (this.material && this.material.uniforms && this.material.uniforms.uTime) {
      this.material.uniforms.uTime.value += deltaSeconds;
    }
  }

  public disposeWater(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export function createWaterMesh(options?: WaterOptions): WaterMesh {
  return new WaterMesh(options);
}
