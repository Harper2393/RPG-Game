import * as THREE from 'three';

export interface WaterOptions {
  width?: number;
  depth?: number;
  segments?: number;
  deepColor?: string;
  shallowColor?: string;
  foamColor?: string;
  sunColor?: string;
  sunDirection?: THREE.Vector3;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying float vElevation;
  varying vec3 vViewPosition;

  void main() {
    vec3 pos = position;

    // Multi-frequency sinusoidal wave displacement
    float w1 = sin(pos.x * 1.5 + uTime * 2.2) * 0.06;
    float w2 = cos(pos.z * 1.9 + uTime * 1.8) * 0.045;
    float w3 = sin((pos.x + pos.z) * 2.4 + uTime * 2.6) * 0.025;
    float elevation = w1 + w2 + w3;
    pos.y += elevation;

    // Analytical normal via partial derivatives
    float ddx = 1.5 * cos(pos.x * 1.5 + uTime * 2.2) * 0.06 + 2.4 * cos((pos.x + pos.z) * 2.4 + uTime * 2.6) * 0.025;
    float ddz = -1.9 * sin(pos.z * 1.9 + uTime * 1.8) * 0.045 + 2.4 * cos((pos.x + pos.z) * 2.4 + uTime * 2.6) * 0.025;
    vec3 calcNormal = normalize(vec3(-ddx, 1.0, -ddz));

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPosition = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * calcNormal);
    vElevation = elevation;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform float uTime;

  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying float vElevation;
  varying vec3 vViewPosition;

  void main() {
    vec3 norm = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    vec3 sunDir = normalize(uSunDirection);

    // Depth-based color gradient
    float depthMix = smoothstep(-0.07, 0.08, vElevation);
    vec3 waterColor = mix(uDeepColor, uShallowColor, depthMix);

    // Blinn-Phong specular glint
    vec3 halfVec = normalize(sunDir + viewDir);
    float specAngle = max(dot(norm, halfVec), 0.0);
    float spec = pow(specAngle, 40.0);
    vec3 specular = uSunColor * spec * 0.95;

    // Foam on wave crests
    float foamMix = smoothstep(0.05, 0.11, vElevation);
    waterColor = mix(waterColor, uFoamColor, foamMix * 0.65);

    // Fresnel rim sheen
    float fresnel = pow(1.0 - max(dot(norm, viewDir), 0.0), 3.0);
    waterColor += uShallowColor * fresnel * 0.28;

    // Shimmer caustic sparkle
    float shimmer = sin(vWorldPosition.x * 6.0 + uTime * 2.8) * cos(vWorldPosition.z * 6.0 + uTime * 2.2);
    waterColor += uSunColor * max(0.0, shimmer) * 0.06;

    gl_FragColor = vec4(waterColor + specular, 0.92);
  }
`;

export class WaterMesh extends THREE.Mesh {
  public override material: THREE.ShaderMaterial;
  private readonly defaultSunDir = new THREE.Vector3(12, 16, 10).normalize();

  constructor(options: WaterOptions = {}) {
    const width = options.width ?? 6.0;
    const depth = options.depth ?? 5.0;
    const segments = options.segments ?? 32;

    const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const material = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(options.deepColor ?? '#134e6f') },
        uShallowColor: { value: new THREE.Color(options.shallowColor ?? '#22d3ee') },
        uFoamColor: { value: new THREE.Color(options.foamColor ?? '#e0f7fa') },
        uSunColor: { value: new THREE.Color(options.sunColor ?? '#ffd79a') },
        uSunDirection: { value: (options.sunDirection ?? new THREE.Vector3(12, 16, 10)).clone().normalize() }
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true
    });

    super(geometry, material);
    this.material = material;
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
