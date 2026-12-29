import * as THREE from 'three';

export interface TextureSet {
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
  normalMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
}

export type ProceduralTextureName =
  | 'cobble'
  | 'masonry'
  | 'timber'
  | 'grass'
  | 'dirt'
  | 'bark'
  | 'cow'
  | 'cowAccent'
  | 'slate'
  | 'runes'
  | 'fabric';

export type FoliageTextureKind = 'oak' | 'pine' | 'willow' | 'yew';

export interface ProceduralTextureLibrary {
  get(name: ProceduralTextureName): TextureSet;
  getRepeat(name: ProceduralTextureName, repeatX: number, repeatY: number): TextureSet;
  getWaterNormal(repeatX?: number, repeatY?: number): THREE.CanvasTexture | null;
  getFoliage(kind: FoliageTextureKind): THREE.CanvasTexture | null;
  readonly available: boolean;
  dispose(): void;
}

export const PROCEDURAL_TEX_SIZE = 1024;
const TEX_SIZE = PROCEDURAL_TEX_SIZE;
const NORMAL_WORK_SIZE = 128;
const WATER_NORMAL_WORK_SIZE = 256;

function canUse2DCanvas(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapInt(n: number, period: number): number {
  const m = n % period;
  return m < 0 ? m + period : m;
}

function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = wrapInt(ix, period);
  const y = wrapInt(iy, period);
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, freq, seed);
  const n10 = hash2(x0 + 1, y0, freq, seed);
  const n01 = hash2(x0, y0 + 1, freq, seed);
  const n11 = hash2(x0 + 1, y0 + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function makeCanvas(size = TEX_SIZE): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function emptySet(): TextureSet {
  return { map: null, bumpMap: null, normalMap: null, roughnessMap: null };
}

function deriveNormalMapFromBump(
  bumpCanvas: HTMLCanvasElement,
  strength = 3.2
): THREE.CanvasTexture | null {
  const work = makeCanvas(NORMAL_WORK_SIZE);
  const target = makeCanvas(TEX_SIZE);
  if (!work || !target) return null;

  const wSize = NORMAL_WORK_SIZE;
  work.ctx.drawImage(bumpCanvas, 0, 0, wSize, wSize);
  const src = work.ctx.getImageData(0, 0, wSize, wSize).data;
  const out = work.ctx.createImageData(wSize, wSize);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = wrapInt(x, wSize);
    const wy = wrapInt(y, wSize);
    return src[(wy * wSize + wx) * 4] / 255;
  };

  for (let y = 0; y < wSize; y++) {
    for (let x = 0; x < wSize; x++) {
      // 3x3 Sobel filter for smooth, tileable tangent-space normals
      const tl = sample(x - 1, y - 1);
      const tc = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const ml = sample(x - 1, y);
      const mr = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const bc = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * (strength * 0.25);
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * (strength * 0.25);
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * wSize + x) * 4;
      dst[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = clampByte((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = clampByte((invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  work.ctx.putImageData(out, 0, 0);
  target.ctx.drawImage(work.canvas, 0, 0, TEX_SIZE, TEX_SIZE);
  return finalizeTexture(target.canvas, false, 1, 1);
}

function finalizeSet(
  cMap: { canvas: HTMLCanvasElement },
  cBump: { canvas: HTMLCanvasElement },
  cRough: { canvas: HTMLCanvasElement },
  normalStrength = 3.2
): TextureSet {
  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    normalMap: deriveNormalMapFromBump(cBump.canvas, normalStrength),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function drawWrapped(
  x: number,
  y: number,
  marginX: number,
  marginY: number,
  size: number,
  drawFn: (ox: number, oy: number) => void
): void {
  const oxList =
    x < marginX ? [0, size] : x > size - marginX ? [-size, 0] : [0];
  const oyList =
    y < marginY ? [0, size] : y > size - marginY ? [-size, 0] : [0];
  for (let i = 0; i < oxList.length; i++) {
    const ox = oxList[i];
    for (let j = 0; j < oyList.length; j++) {
      drawFn(ox, oyList[j]);
    }
  }
}

function buildCobbleSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(1013);

  // Dark recessed mortar base
  cMap.ctx.fillStyle = '#26211c';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#181818';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#efefef';
  cRough.ctx.fillRect(0, 0, s, s);

  // Lush dark-emerald moss laced along mortar crevices
  for (let i = 0; i < 240; i++) {
    const mx = rng() * s;
    const my = rng() * s;
    const mr = (7 + rng() * 19) * k;
    const col =
      rng() > 0.48
        ? 'rgba(46, 86, 42, 0.58)'
        : rng() > 0.35
          ? 'rgba(72, 118, 54, 0.48)'
          : 'rgba(34, 64, 34, 0.52)';
    drawWrapped(mx, my, mr + 2, mr + 2, s, (ox, oy) => {
      cMap.ctx.fillStyle = col;
      cMap.ctx.beginPath();
      cMap.ctx.arc(mx + ox, my + oy, mr, 0, Math.PI * 2);
      cMap.ctx.fill();
    });
  }

  const palette = ['#7b6e61', '#8e7f6f', '#62584f', '#807264', '#6d6359', '#948370'];
  const rows = 8;
  const cols = 6;
  const rowH = s / rows;
  const colW = s / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.48);
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * colW + offset + (rng() - 0.5) * 10 * k;
      const cy = (r + 0.5) * rowH + (rng() - 0.5) * 6 * k;
      const w = colW * (0.76 + rng() * 0.14);
      const h = rowH * (0.74 + rng() * 0.15);
      const rad = (10 + rng() * 7) * k;
      const baseColor = palette[Math.floor(rng() * palette.length)];
      const shadeShift = (rng() - 0.5) * 26;
      const bumpVal = clampByte(174 + shadeShift);
      // Damp specular cobble centers (lower roughness in middle, rougher near mortar)
      const roughEdge = clampByte(206 + (rng() - 0.5) * 24);
      const roughCenter = clampByte(118 + (rng() - 0.5) * 28);

      drawWrapped(cx, cy, w * 0.6 + 8 * k, h * 0.6 + 8 * k, s, (ox, oy) => {
        const px = cx + ox;
        const py = cy + oy;
        const x0 = px - w / 2;
        const y0 = py - h / 2;

        // Ambient shadow rim
        cMap.ctx.fillStyle = 'rgba(18, 15, 13, 0.58)';
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0 - 2.5 * k, y0 - 1.5 * k, w + 5 * k, h + 5 * k, rad + 2 * k);
        cMap.ctx.fill();

        // Main paver body with warm worn top-left gradient
        const grad = cMap.ctx.createLinearGradient(x0, y0, x0 + w * 0.42, y0 + h);
        grad.addColorStop(0, tintHex(baseColor, 24));
        grad.addColorStop(0.58, baseColor);
        grad.addColorStop(1, tintHex(baseColor, -26));
        cMap.ctx.fillStyle = grad;
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0, y0, w, h, rad);
        cMap.ctx.fill();

        // Bevel highlight on worn upper rim
        cMap.ctx.strokeStyle = 'rgba(242, 224, 196, 0.28)';
        cMap.ctx.lineWidth = 2.2 * k;
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0 + 2 * k, y0 + 2 * k, w - 4 * k, h - 4 * k, Math.max(2, rad - 2 * k));
        cMap.ctx.stroke();

        // Fine hairline weathering cracks on flagstones
        if (rng() > 0.52) {
          cMap.ctx.strokeStyle = 'rgba(26, 22, 18, 0.34)';
          cMap.ctx.lineWidth = 1.2 * k;
          cMap.ctx.beginPath();
          const sx = x0 + w * (0.2 + rng() * 0.6);
          const sy = y0 + h * (0.15 + rng() * 0.35);
          cMap.ctx.moveTo(sx, sy);
          cMap.ctx.lineTo(sx + (rng() - 0.5) * 24 * k, sy + (8 + rng() * 22) * k);
          cMap.ctx.stroke();
        }

        // Creeping emerald moss flecks along paver border
        if (rng() > 0.45) {
          cMap.ctx.fillStyle = 'rgba(62, 108, 48, 0.44)';
          cMap.ctx.beginPath();
          cMap.ctx.arc(x0 + rng() * w, y0 + h - 3 * k, (4 + rng() * 7) * k, 0, Math.PI * 2);
          cMap.ctx.fill();
        }

        // Rounded dome bump profile
        const bGrad = cBump.ctx.createRadialGradient(px, py, Math.min(w, h) * 0.1, px, py, Math.max(w, h) * 0.58);
        bGrad.addColorStop(0, `rgb(${clampByte(bumpVal + 36)},${clampByte(bumpVal + 36)},${clampByte(bumpVal + 36)})`);
        bGrad.addColorStop(0.76, `rgb(${bumpVal},${bumpVal},${bumpVal})`);
        bGrad.addColorStop(1, 'rgb(88,88,88)');
        cBump.ctx.fillStyle = bGrad;
        cBump.ctx.beginPath();
        drawRoundRect(cBump.ctx, x0, y0, w, h, rad);
        cBump.ctx.fill();

        // Damp center roughness gradient
        const rGrad = cRough.ctx.createRadialGradient(px, py, Math.min(w, h) * 0.08, px, py, Math.max(w, h) * 0.56);
        rGrad.addColorStop(0, `rgb(${roughCenter},${roughCenter},${roughCenter})`);
        rGrad.addColorStop(1, `rgb(${roughEdge},${roughEdge},${roughEdge})`);
        cRough.ctx.fillStyle = rGrad;
        cRough.ctx.beginPath();
        drawRoundRect(cRough.ctx, x0, y0, w, h, rad);
        cRough.ctx.fill();
      });
    }
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 1800; i++) {
    const sx = rng() * s;
    const sy = rng() * s;
    const a = 0.08 + rng() * 0.14;
    cMap.ctx.fillStyle = rng() > 0.5 ? `rgba(255,245,225,${a})` : `rgba(24,20,16,${a})`;
    cMap.ctx.fillRect(sx, sy, 2, 2);
  }

  return finalizeSet(cMap, cBump, cRough, 4.6);
}

function buildMasonrySet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(2027);

  // Chiseled dark mortar base
  cMap.ctx.fillStyle = '#2d2825';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#1c1c1c';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#ebebeb';
  cRough.ctx.fillRect(0, 0, s, s);

  // Twilight Princess weathered sandstone & slate ashlar variation
  const ashlarPalette = ['#756960', '#817366', '#615a56', '#8a7b6c', '#575356', '#6d6664'];
  const rows = 8;
  const cols = 4;
  const rowH = s / rows;
  const colW = s / cols;
  const mortar = 5 * k;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + mortar * 0.5;
      const by = r * rowH + mortar * 0.5;
      const bw = colW - mortar;
      const bh = rowH - mortar;
      const base = ashlarPalette[Math.floor(rng() * ashlarPalette.length)];
      const bumpV = clampByte(162 + (rng() - 0.5) * 48);
      const roughV = clampByte(178 + (rng() - 0.5) * 38);

      const grad = cMap.ctx.createLinearGradient(bx, by, bx + bw * 0.15, by + bh);
      grad.addColorStop(0, tintHex(base, 18));
      grad.addColorStop(0.65, base);
      grad.addColorStop(1, tintHex(base, -22));

      cMap.ctx.fillStyle = grad;
      cMap.ctx.fillRect(bx, by, bw, bh);

      // Chipped stone edge bevel & under-cut shadow
      cMap.ctx.fillStyle = 'rgba(242, 228, 204, 0.2)';
      cMap.ctx.fillRect(bx + 2 * k, by + 2 * k, bw - 4 * k, 3 * k);
      cMap.ctx.fillStyle = 'rgba(18, 15, 16, 0.3)';
      cMap.ctx.fillRect(bx, by + bh - 4 * k, bw, 4 * k);

      // Chipped corner notches
      if (rng() > 0.4) {
        const cx = rng() > 0.5 ? bx : bx + bw;
        const cy = rng() > 0.5 ? by : by + bh;
        cMap.ctx.fillStyle = 'rgba(38, 33, 30, 0.55)';
        cMap.ctx.beginPath();
        cMap.ctx.arc(cx, cy, (4 + rng() * 6) * k, 0, Math.PI * 2);
        cMap.ctx.fill();
        cBump.ctx.fillStyle = '#323232';
        cBump.ctx.beginPath();
        cBump.ctx.arc(cx, cy, (4 + rng() * 6) * k, 0, Math.PI * 2);
        cBump.ctx.fill();
      }

      // Painterly chisel striations & surface pitting
      for (let st = 0; st < 18; st++) {
        const lx = bx + 6 * k + rng() * (bw - 14 * k);
        const ly = by + 6 * k + rng() * (bh - 12 * k);
        cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,232,0.08)' : 'rgba(18,16,15,0.10)';
        cMap.ctx.fillRect(lx, ly, (10 + rng() * 20) * k, 2 * k);
      }

      cBump.ctx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      cBump.ctx.fillRect(bx, by, bw, bh);
      cBump.ctx.strokeStyle = 'rgba(235,235,235,0.45)';
      cBump.ctx.lineWidth = 2 * k;
      cBump.ctx.strokeRect(bx + k, by + k, bw - 2 * k, bh - 2 * k);

      cRough.ctx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      cRough.ctx.fillRect(bx, by, bw, bh);
    }
  }

  // Creeping dark-emerald moss veins & vertical dampness streaks
  for (let i = 0; i < 72; i++) {
    const sx = rng() * s;
    const sy = rng() * s;
    const sh = (44 + rng() * 140) * k;
    const sw = (5 + rng() * 18) * k;
    const isMoss = rng() > 0.44;
    const g = cMap.ctx.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, isMoss ? 'rgba(42,82,40,0)' : 'rgba(24,20,22,0)');
    g.addColorStop(0.5, isMoss ? 'rgba(54,96,46,0.34)' : 'rgba(24,20,22,0.22)');
    g.addColorStop(1, isMoss ? 'rgba(42,82,40,0)' : 'rgba(24,20,22,0)');
    cMap.ctx.fillStyle = g;
    cMap.ctx.fillRect(sx, sy, sw, sh);
  }

  // Fine stone speckles
  for (let i = 0; i < 1600; i++) {
    const sx = rng() * s;
    const sy = rng() * s;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(255,244,228,0.08)' : 'rgba(20,18,16,0.1)';
    cMap.ctx.fillRect(sx, sy, 2, 2);
  }

  return finalizeSet(cMap, cBump, cRough, 4.4);
}

function buildTimberSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(3037);
  const planks = 6;
  const plankH = s / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const baseHue = ['#7a5233', '#6b462a', '#855b38', '#624026', '#724c2e'][p % 5];
    cMap.ctx.fillStyle = baseHue;
    cMap.ctx.fillRect(0, y0, s, plankH);

    const bBase = clampByte(150 + (rng() - 0.5) * 28);
    cBump.ctx.fillStyle = `rgb(${bBase},${bBase},${bBase})`;
    cBump.ctx.fillRect(0, y0, s, plankH);
    const rBase = clampByte(188 + (rng() - 0.5) * 26);
    cRough.ctx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    cRough.ctx.fillRect(0, y0, s, plankH);

    // Dense flowing horizontal wood grain striations
    for (let g = 0; g < 38; g++) {
      const gy = y0 + (g / 38) * plankH;
      const freq = (1 + Math.floor(rng() * 3)) * Math.PI * 2;
      const amp = (1.5 + rng() * 4.2) * k;
      const phase = rng() * Math.PI * 2;
      cMap.ctx.strokeStyle =
        g % 3 === 0 ? 'rgba(38, 22, 10, 0.30)' : 'rgba(182, 134, 82, 0.18)';
      cMap.ctx.lineWidth = (1.0 + rng() * 1.4) * k;
      cMap.ctx.beginPath();
      cBump.ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const y = gy + Math.sin((x / s) * freq + phase) * amp;
        if (x === 0) {
          cMap.ctx.moveTo(x, y);
          cBump.ctx.moveTo(x, y);
        } else {
          cMap.ctx.lineTo(x, y);
          cBump.ctx.lineTo(x, y);
        }
      }
      cMap.ctx.stroke();

      cBump.ctx.strokeStyle = g % 3 === 0 ? 'rgba(85,85,85,0.48)' : 'rgba(200,200,200,0.3)';
      cBump.ctx.lineWidth = 1.2 * k;
      cBump.ctx.stroke();
    }

    // Wood knots with concentric grain rings
    if (rng() > 0.3) {
      const kx = (60 + rng() * 390) * k;
      const ky = y0 + (22 + rng() * 42) * k;
      cMap.ctx.strokeStyle = 'rgba(36, 20, 9, 0.5)';
      cMap.ctx.lineWidth = 1.8 * k;
      for (let r = 3; r <= 13; r += 3.2) {
        cMap.ctx.beginPath();
        cMap.ctx.ellipse(kx, ky, r * 1.7 * k, r * 0.85 * k, 0, 0, Math.PI * 2);
        cMap.ctx.stroke();
      }
      cBump.ctx.strokeStyle = 'rgba(40,40,40,0.5)';
      cBump.ctx.lineWidth = 2 * k;
      cBump.ctx.beginPath();
      cBump.ctx.ellipse(kx, ky, 14 * k, 7 * k, 0, 0, Math.PI * 2);
      cBump.ctx.stroke();
    }

    // Plank seam + bevel lip
    cMap.ctx.fillStyle = '#24150b';
    cMap.ctx.fillRect(0, y0, s, 3 * k);
    cMap.ctx.fillStyle = 'rgba(226, 184, 132, 0.22)';
    cMap.ctx.fillRect(0, y0 + 3 * k, s, 2 * k);
    cBump.ctx.fillStyle = '#141414';
    cBump.ctx.fillRect(0, y0, s, 4 * k);

    // Wrought-iron studs near cross-joint
    const seamX = Math.floor((((p * 173 + 90) % 432) + 40) * k);
    cMap.ctx.fillStyle = '#26170d';
    cMap.ctx.fillRect(seamX, y0 + 3 * k, 2.5 * k, plankH - 3 * k);
    for (const nx of [seamX - 11 * k, seamX + 13 * k]) {
      for (const ny of [y0 + 18 * k, y0 + plankH - 18 * k]) {
        cMap.ctx.fillStyle = '#1c1f26';
        cMap.ctx.beginPath();
        cMap.ctx.arc(nx, ny, 3.6 * k, 0, Math.PI * 2);
        cMap.ctx.fill();
        cMap.ctx.fillStyle = '#7c8391';
        cMap.ctx.beginPath();
        cMap.ctx.arc(nx - 0.9 * k, ny - 0.9 * k, 1.3 * k, 0, Math.PI * 2);
        cMap.ctx.fill();
        cBump.ctx.fillStyle = '#f2f2f2';
        cBump.ctx.beginPath();
        cBump.ctx.arc(nx, ny, 3.8 * k, 0, Math.PI * 2);
        cBump.ctx.fill();
        cRough.ctx.fillStyle = '#5a5a5a';
        cRough.ctx.beginPath();
        cRough.ctx.arc(nx, ny, 3.8 * k, 0, Math.PI * 2);
        cRough.ctx.fill();
      }
    }
  }

  return finalizeSet(cMap, cBump, cRough, 3.8);
}

function buildGrassSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(4099);

  // Bright emerald-olive base so terrain vertex colors multiply richly without muddying
  cMap.ctx.fillStyle = '#92a67a';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#7a7a7a';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#dcdcdc';
  cRough.ctx.fillRect(0, 0, s, s);

  // Soft clover shadows & sunlit golden-olive patches
  for (let i = 0; i < 160; i++) {
    const px = rng() * s;
    const py = rng() * s;
    const pr = (20 + rng() * 46) * k;
    const tone =
      i % 3 === 0
        ? 'rgba(42, 78, 48, 0.25)'
        : i % 3 === 1
          ? 'rgba(154, 184, 88, 0.26)'
          : 'rgba(72, 118, 62, 0.22)';
    drawWrapped(px, py, pr + 2, pr + 2, s, (ox, oy) => {
      cMap.ctx.fillStyle = tone;
      cMap.ctx.beginPath();
      cMap.ctx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
      cMap.ctx.fill();
    });
  }

  // Painterly blade tuft strokes
  const strokePalette = ['#4b7a3d', '#679c4a', '#355c33', '#a6c466', '#2e4e34', '#c2d274'];
  const bladeMargin = 28 * k;
  for (let i = 0; i < 1900; i++) {
    const bx = rng() * s;
    const by = rng() * s;
    const len = (9 + rng() * 19) * k;
    const sway = (rng() - 0.5) * 9 * k;
    const col = strokePalette[Math.floor(rng() * strokePalette.length)];
    const w = (1.4 + rng() * 2.1) * k;
    const bumpShade = clampByte(115 + rng() * 125);

    drawWrapped(bx, by, bladeMargin, bladeMargin, s, (ox, oy) => {
      const px = bx + ox;
      const py = by + oy;
      cMap.ctx.strokeStyle = col;
      cMap.ctx.lineWidth = w;
      cMap.ctx.lineCap = 'round';
      cMap.ctx.beginPath();
      cMap.ctx.moveTo(px, py);
      cMap.ctx.quadraticCurveTo(px + sway * 0.5, py - len * 0.5, px + sway, py - len);
      cMap.ctx.stroke();

      cBump.ctx.strokeStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
      cBump.ctx.lineWidth = w;
      cBump.ctx.beginPath();
      cBump.ctx.moveTo(px, py);
      cBump.ctx.lineTo(px + sway, py - len);
      cBump.ctx.stroke();
    });
  }

  return finalizeSet(cMap, cBump, cRough, 3.0);
}

function buildDirtSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(7719);

  cMap.ctx.fillStyle = '#a08a68';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#7c7c7c';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#d6d6d6';
  cRough.ctx.fillRect(0, 0, s, s);

  // Soft clods, dry patches, and subtle moisture variation
  for (let i = 0; i < 140; i++) {
    const px = rng() * s;
    const py = rng() * s;
    const pr = (18 + rng() * 44) * k;
    const tone =
      i % 4 === 0
        ? 'rgba(122, 96, 68, 0.24)'
        : i % 4 === 1
          ? 'rgba(178, 152, 116, 0.22)'
          : i % 4 === 2
            ? 'rgba(96, 76, 56, 0.2)'
            : 'rgba(150, 126, 94, 0.18)';
    drawWrapped(px, py, pr + 2, pr + 2, s, (ox, oy) => {
      cMap.ctx.fillStyle = tone;
      cMap.ctx.beginPath();
      cMap.ctx.ellipse(px + ox, py + oy, pr, pr * (0.65 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
      cMap.ctx.fill();
    });
  }

  // Fine gravel/speckle and tiny stones for a hand-worked dirt feel
  const specklePalette = ['#6f5a42', '#b6a084', '#8a7458', '#c0ad90'];
  for (let i = 0; i < 2600; i++) {
    const px = rng() * s;
    const py = rng() * s;
    const r = (0.5 + rng() * 1.8) * k;
    const col = specklePalette[Math.floor(rng() * specklePalette.length)];
    drawWrapped(px, py, 2, 2, s, (ox, oy) => {
      cMap.ctx.fillStyle = col;
      cMap.ctx.beginPath();
      cMap.ctx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
      cMap.ctx.fill();

      cBump.ctx.fillStyle = `rgb(${clampByte(120 + rng() * 90)},${clampByte(120 + rng() * 90)},${clampByte(120 + rng() * 90)})`;
      cBump.ctx.beginPath();
      cBump.ctx.arc(px + ox, py + oy, r * 0.9, 0, Math.PI * 2);
      cBump.ctx.fill();
    });
  }

  // A few larger pebbles
  for (let i = 0; i < 26; i++) {
    const px = rng() * s;
    const py = rng() * s;
    const pr = (3 + rng() * 7) * k;
    drawWrapped(px, py, pr + 2, pr + 2, s, (ox, oy) => {
      cMap.ctx.fillStyle = rng() > 0.5 ? '#8b7a63' : '#a8977d';
      cMap.ctx.beginPath();
      cMap.ctx.ellipse(px + ox, py + oy, pr, pr * 0.72, rng() * Math.PI, 0, Math.PI * 2);
      cMap.ctx.fill();
      cBump.ctx.fillStyle = 'rgb(150,150,150)';
      cBump.ctx.beginPath();
      cBump.ctx.ellipse(px + ox, py + oy, pr, pr * 0.72, 0, 0, Math.PI * 2);
      cBump.ctx.fill();
    });
  }

  return finalizeSet(cMap, cBump, cRough, 2.4);
}

function buildBarkSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(5107);

  cMap.ctx.fillStyle = '#473020';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#5c5c5c';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#eaeaea';
  cRough.ctx.fillRect(0, 0, s, s);

  // Deep twisted vertical bark ridges
  for (let i = 0; i < 150; i++) {
    const x0 = (i / 150) * s + (rng() - 0.5) * 6 * k;
    const width = (3.8 + rng() * 9.5) * k;
    const isRidge = i % 2 === 0;
    const col = isRidge ? (rng() > 0.5 ? '#644730' : '#583e2a') : '#291b11';
    const bCol = isRidge ? 'rgb(208,208,208)' : 'rgb(34,34,34)';
    const phase = rng() * Math.PI * 2;
    const freq = (1 + Math.floor(rng() * 2)) * Math.PI * 2;

    cMap.ctx.strokeStyle = col;
    cMap.ctx.lineWidth = width;
    cMap.ctx.beginPath();
    cBump.ctx.strokeStyle = bCol;
    cBump.ctx.lineWidth = width;
    cBump.ctx.beginPath();
    for (let y = 0; y <= s; y += 16) {
      const x = x0 + Math.sin((y / s) * freq + phase) * 6.5 * k;
      if (y === 0) {
        cMap.ctx.moveTo(x, y);
        cBump.ctx.moveTo(x, y);
      } else {
        cMap.ctx.lineTo(x, y);
        cBump.ctx.lineTo(x, y);
      }
    }
    cMap.ctx.stroke();
    cBump.ctx.stroke();
  }

  // Mossy crevice flecks
  for (let i = 0; i < 140; i++) {
    const mx = rng() * s;
    const my = rng() * s;
    const r = (4 + rng() * 10) * k;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(58, 98, 48, 0.52)' : 'rgba(92, 128, 62, 0.36)';
    cMap.ctx.beginPath();
    cMap.ctx.ellipse(mx, my, r * 0.65, r * 1.4, 0, 0, Math.PI * 2);
    cMap.ctx.fill();
  }

  return finalizeSet(cMap, cBump, cRough, 5.2);
}

function buildCowSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(6311);

  // Warm off-white coat base with soft broad tonal variation.
  cMap.ctx.fillStyle = '#f1eadc';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#808080';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#d8d8d8';
  cRough.ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 22; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = (140 + rng() * 240) * k;
    const wash = cMap.ctx.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, rng() > 0.5 ? 'rgba(255,253,246,0.24)' : 'rgba(146,136,120,0.12)');
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    cMap.ctx.fillStyle = wash;
    cMap.ctx.fillRect(x - r, y - r, r * 2, r * 2);
    cBump.ctx.fillStyle = rng() > 0.5 ? 'rgba(214,214,214,0.10)' : 'rgba(86,86,86,0.10)';
    cBump.ctx.beginPath();
    cBump.ctx.arc(x, y, r, 0, Math.PI * 2);
    cBump.ctx.fill();
  }

  // Fine fur speckle.
  for (let i = 0; i < 1200; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const light = rng() > 0.42;
    cMap.ctx.fillStyle = light ? 'rgba(255,255,250,0.16)' : 'rgba(118,110,98,0.10)';
    cMap.ctx.fillRect(x, y, 2 * k, 2 * k);
    cRough.ctx.fillStyle = light ? 'rgba(242,242,242,0.20)' : 'rgba(188,188,188,0.18)';
    cRough.ctx.fillRect(x, y, 3 * k, 3 * k);
  }

  // Black dairy spots: overlapping organic blobs with a soft shadow edge.
  const spotCount = 22;
  for (let i = 0; i < spotCount; i++) {
    const cx = rng() * s;
    const cy = rng() * s;
    const radius = (30 + rng() * 115) * k;
    const blobs = 3 + Math.floor(rng() * 5);
    const spots: Array<[number, number, number]> = [];
    for (let b = 0; b < blobs; b++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * radius * 0.55;
      spots.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, radius * (0.45 + rng() * 0.65)]);
    }

    cMap.ctx.fillStyle = 'rgba(44, 37, 30, 0.22)';
    for (const [px, py, pr] of spots) {
      cMap.ctx.beginPath();
      cMap.ctx.ellipse(px + 5 * k, py + 7 * k, pr, pr * 0.82, rng() * Math.PI, 0, Math.PI * 2);
      cMap.ctx.fill();
    }

    cMap.ctx.fillStyle = '#1d1b18';
    for (const [px, py, pr] of spots) {
      cMap.ctx.beginPath();
      cMap.ctx.ellipse(px, py, pr, pr * (0.62 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
      cMap.ctx.fill();
    }

    // Subtle mottling inside the black patch.
    for (let b = 0; b < 22; b++) {
      const px = cx + (rng() - 0.5) * radius * 1.7;
      const py = cy + (rng() - 0.5) * radius * 1.7;
      cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(66, 59, 50, 0.26)' : 'rgba(18, 16, 14, 0.32)';
      cMap.ctx.fillRect(px, py, (2 + rng() * 5) * k, (2 + rng() * 5) * k);
    }

    cBump.ctx.fillStyle = '#2a2a2a';
    for (const [px, py, pr] of spots) {
      cBump.ctx.beginPath();
      cBump.ctx.ellipse(px, py, pr, pr * 0.8, rng() * Math.PI, 0, Math.PI * 2);
      cBump.ctx.fill();
    }
    cRough.ctx.fillStyle = '#b8b8b8';
    for (const [px, py, pr] of spots) {
      cRough.ctx.beginPath();
      cRough.ctx.ellipse(px, py, pr, pr * 0.8, rng() * Math.PI, 0, Math.PI * 2);
      cRough.ctx.fill();
    }
  }

  return finalizeSet(cMap, cBump, cRough, 2.2);
}

function buildCowAccentSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(7419);

  // Pink muzzle/udder base with soft mottling.
  cMap.ctx.fillStyle = '#e8b4ab';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#808080';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#d8d8d8';
  cRough.ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 120; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = (18 + rng() * 90) * k;
    const wash = cMap.ctx.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, rng() > 0.5 ? 'rgba(226,160,150,0.30)' : 'rgba(246,201,190,0.26)');
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    cMap.ctx.fillStyle = wash;
    cMap.ctx.fillRect(x - r, y - r, r * 2, r * 2);
    cBump.ctx.fillStyle = rng() > 0.5 ? 'rgba(206,206,206,0.14)' : 'rgba(92,92,92,0.14)';
    cBump.ctx.beginPath();
    cBump.ctx.arc(x, y, r, 0, Math.PI * 2);
    cBump.ctx.fill();
  }

  for (let i = 0; i < 420; i++) {
    const x = rng() * s;
    const y = rng() * s;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(196,122,114,0.16)' : 'rgba(248,211,200,0.18)';
    cMap.ctx.fillRect(x, y, (2 + rng() * 5) * k, (2 + rng() * 5) * k);
    cRough.ctx.fillStyle = rng() > 0.5 ? 'rgba(214,214,214,0.16)' : 'rgba(188,188,188,0.16)';
    cRough.ctx.fillRect(x, y, (2 + rng() * 5) * k, (2 + rng() * 5) * k);
  }

  return finalizeSet(cMap, cBump, cRough, 1.6);
}

function buildSlateSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(6133);

  cMap.ctx.fillStyle = '#221e31';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#242424';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#c8c8c8';
  cRough.ctx.fillRect(0, 0, s, s);

  const slatePalette = ['#423b58', '#544c6a', '#2e2940', '#4d4464', '#39334f'];
  const rows = 10;
  const cols = 8;
  const rowH = s / rows;
  const colW = s / cols;

  for (let r = rows; r >= -1; r--) {
    const offset = wrapInt(r, 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx = c * colW + offset + colW * 0.5;
      const ty = r * rowH;
      const w = colW * 1.04;
      const h = rowH * 1.24;
      const base = slatePalette[Math.floor(rng() * slatePalette.length)];
      const bumpV = clampByte(156 + (rng() - 0.5) * 38);
      const roughV = clampByte(138 + (rng() - 0.5) * 34);

      const drawScallop = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, ty);
        ctx.lineTo(cx + w / 2, ty);
        ctx.lineTo(cx + w / 2, ty + h * 0.62);
        ctx.quadraticCurveTo(cx, ty + h * 1.15, cx - w / 2, ty + h * 0.62);
        ctx.closePath();
      };

      // Shadow under shingle lip
      cMap.ctx.save();
      cMap.ctx.translate(0, 4 * k);
      drawScallop(cMap.ctx);
      cMap.ctx.fillStyle = 'rgba(12, 10, 20, 0.56)';
      cMap.ctx.fill();
      cMap.ctx.restore();

      const grad = cMap.ctx.createLinearGradient(cx, ty, cx, ty + h);
      grad.addColorStop(0, tintHex(base, -14));
      grad.addColorStop(0.52, base);
      grad.addColorStop(1, tintHex(base, 26));
      drawScallop(cMap.ctx);
      cMap.ctx.fillStyle = grad;
      cMap.ctx.fill();

      cMap.ctx.strokeStyle = 'rgba(176, 168, 214, 0.28)';
      cMap.ctx.lineWidth = 1.6 * k;
      cMap.ctx.stroke();

      // Occasional weathered lichen edge
      if (rng() > 0.68) {
        cMap.ctx.fillStyle = 'rgba(116, 148, 92, 0.34)';
        cMap.ctx.beginPath();
        cMap.ctx.arc(cx + (rng() - 0.5) * w * 0.45, ty + h * 0.72, (4 + rng() * 6) * k, 0, Math.PI * 2);
        cMap.ctx.fill();
      }

      drawScallop(cBump.ctx);
      cBump.ctx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      cBump.ctx.fill();
      cBump.ctx.strokeStyle = '#efefef';
      cBump.ctx.lineWidth = 1.8 * k;
      cBump.ctx.stroke();

      drawScallop(cRough.ctx);
      cRough.ctx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      cRough.ctx.fill();
    }
  }

  return finalizeSet(cMap, cBump, cRough, 4.2);
}

function buildRunesSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const k = s / 512;
  const rng = mulberry32(7331);

  // Dark carved monolith basalt
  cMap.ctx.fillStyle = '#252630';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#9c9c9c';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#cbcbcb';
  cRough.ctx.fillRect(0, 0, s, s);

  // Stone grain & strata
  for (let i = 0; i < 420; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const w = (16 + rng() * 90) * k;
    const h = (3 + rng() * 14) * k;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(66, 68, 86, 0.22)' : 'rgba(18, 18, 26, 0.28)';
    cMap.ctx.fillRect(x, y, w, h);
    cBump.ctx.fillStyle = rng() > 0.5 ? 'rgba(195,195,195,0.18)' : 'rgba(92,92,92,0.22)';
    cBump.ctx.fillRect(x, y, w, h);
  }

  // Carved horizontal seam frames
  for (const fy of [64 * k, 192 * k, 320 * k, 448 * k]) {
    cMap.ctx.fillStyle = 'rgba(12, 12, 18, 0.72)';
    cMap.ctx.fillRect(0, fy - 4 * k, s, 8 * k);
    cBump.ctx.fillStyle = '#222222';
    cBump.ctx.fillRect(0, fy - 4 * k, s, 8 * k);
  }

  // Glowing angular Twilight-style arcane rune circuitry (#38bdf8 cyan & #f5b952 gold accents)
  const drawCircuit = (
    pts: Array<[number, number]>,
    color: string,
    glow: string,
    width: number
  ) => {
    const strokePts = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * k, py * k);
        else ctx.lineTo(px * k, py * k);
      });
      ctx.stroke();
    };

    cMap.ctx.save();
    cMap.ctx.lineCap = 'round';
    cMap.ctx.lineJoin = 'miter';
    cMap.ctx.strokeStyle = glow;
    cMap.ctx.lineWidth = (width + 6) * k;
    strokePts(cMap.ctx);
    cMap.ctx.strokeStyle = color;
    cMap.ctx.lineWidth = width * k;
    strokePts(cMap.ctx);
    cMap.ctx.restore();

    // Deeply carved channel in bump map & smooth glossy channel in roughness map
    cBump.ctx.save();
    cBump.ctx.strokeStyle = '#181818';
    cBump.ctx.lineWidth = (width + 4) * k;
    cBump.ctx.lineCap = 'round';
    strokePts(cBump.ctx);
    cBump.ctx.restore();

    cRough.ctx.save();
    cRough.ctx.strokeStyle = '#383838';
    cRough.ctx.lineWidth = (width + 2) * k;
    strokePts(cRough.ctx);
    cRough.ctx.restore();
  };

  const cyanCircuits: Array<Array<[number, number]>> = [
    [
      [48, 96],
      [112, 96],
      [144, 128],
      [256, 128],
      [288, 96],
      [352, 96],
      [384, 128],
      [464, 128]
    ],
    [
      [96, 128],
      [96, 224],
      [160, 288],
      [160, 416]
    ],
    [
      [256, 128],
      [256, 208],
      [208, 256],
      [256, 304],
      [304, 256],
      [256, 208]
    ],
    [
      [256, 304],
      [256, 400],
      [208, 432],
      [112, 432]
    ],
    [
      [368, 128],
      [368, 256],
      [424, 312],
      [424, 416]
    ],
    [
      [36, 368],
      [96, 368],
      [128, 336],
      [160, 336]
    ]
  ];
  for (const pts of cyanCircuits) {
    drawCircuit(pts, '#38bdf8', 'rgba(56, 189, 248, 0.28)', 4.2);
  }

  const goldCircuits: Array<Array<[number, number]>> = [
    [
      [184, 80],
      [256, 80],
      [280, 104]
    ],
    [
      [256, 232],
      [280, 256],
      [256, 280],
      [232, 256],
      [256, 232]
    ],
    [
      [304, 368],
      [368, 368],
      [392, 344]
    ]
  ];
  for (const pts of goldCircuits) {
    drawCircuit(pts, '#f5b952', 'rgba(245, 185, 82, 0.24)', 3.2);
  }

  // Carved corner sigil squares
  for (const [gx, gy] of [
    [64, 256],
    [448, 256],
    [256, 48],
    [256, 464]
  ]) {
    cMap.ctx.fillStyle = '#38bdf8';
    cMap.ctx.fillRect((gx - 6) * k, (gy - 6) * k, 12 * k, 12 * k);
    cBump.ctx.fillStyle = '#e6e6e6';
    cBump.ctx.fillRect((gx - 10) * k, (gy - 10) * k, 20 * k, 20 * k);
  }

  return finalizeSet(cMap, cBump, cRough, 5.4);
}

function buildFabricSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(8423);

  // Near-neutral bright twill base so tunic/cape hex colors tint faithfully
  cMap.ctx.fillStyle = '#d9d5cc';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#808080';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#d2d2d2';
  cRough.ctx.fillRect(0, 0, s, s);

  const step = 8;
  // Soft fine linen/wool twill warp & weft woven threads (avoid coarse burlap look up close)
  for (let y = 0; y < s; y += step) {
    const shade = (y / step) % 2 === 0 ? 'rgba(255,252,246,0.10)' : 'rgba(62,56,48,0.08)';
    cMap.ctx.fillStyle = shade;
    cMap.ctx.fillRect(0, y, s, 4);
    cBump.ctx.fillStyle = (y / step) % 2 === 0 ? '#929292' : '#707070';
    cBump.ctx.fillRect(0, y, s, 4);
  }
  for (let x = 0; x < s; x += step) {
    const shade = (x / step) % 2 === 0 ? 'rgba(255,252,246,0.08)' : 'rgba(54,48,42,0.08)';
    cMap.ctx.fillStyle = shade;
    cMap.ctx.fillRect(x, 0, 4, s);
    cBump.ctx.fillStyle = (x / step) % 2 === 0 ? 'rgba(170,170,170,0.32)' : 'rgba(104,104,104,0.32)';
    cBump.ctx.fillRect(x, 0, 4, s);
  }

  // Gentle diagonal twill weave sheen
  cMap.ctx.strokeStyle = 'rgba(72, 66, 58, 0.055)';
  cMap.ctx.lineWidth = 2;
  cBump.ctx.strokeStyle = 'rgba(195, 195, 195, 0.16)';
  cBump.ctx.lineWidth = 2;
  for (let d = -s; d < s * 2; d += 16) {
    cMap.ctx.beginPath();
    cMap.ctx.moveTo(d, 0);
    cMap.ctx.lineTo(d + s, s);
    cMap.ctx.stroke();

    cBump.ctx.beginPath();
    cBump.ctx.moveTo(d, 0);
    cBump.ctx.lineTo(d + s, s);
    cBump.ctx.stroke();
  }

  // Subtle fiber slub speckles
  for (let i = 0; i < 1600; i++) {
    const fx = rng() * s;
    const fy = rng() * s;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,250,0.06)' : 'rgba(38,34,30,0.06)';
    cMap.ctx.fillRect(fx, fy, 3, 2);
    cRough.ctx.fillStyle = rng() > 0.5 ? 'rgba(225,225,225,0.18)' : 'rgba(182,182,182,0.18)';
    cRough.ctx.fillRect(fx, fy, 4, 4);
  }

  return finalizeSet(cMap, cBump, cRough, 1.5);
}

function buildWaterNormalMap(): THREE.CanvasTexture | null {
  // 256px heightfield -> Sobel normal -> upscaled cleanly onto 1024px canvas
  const size = WATER_NORMAL_WORK_SIZE;
  const target = makeCanvas(TEX_SIZE);
  if (!target) return null;

  const work = makeCanvas(size);
  if (!work) return null;

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm(u, v, 4, 3, 701);
      const n2 = tileableFbm(u + 0.37, v + 0.61, 8, 2, 919);
      const ripple = Math.sin(u * Math.PI * 2 * 4 + n1 * 3.0) * 0.14;
      heights[y * size + x] = n1 * 0.56 + n2 * 0.3 + ripple;
    }
  }

  const img = work.ctx.createImageData(size, size);
  const strength = 5.8;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      img.data[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  work.ctx.putImageData(img, 0, 0);
  target.ctx.drawImage(work.canvas, 0, 0, TEX_SIZE, TEX_SIZE);
  return finalizeTexture(target.canvas, false, 1, 1);
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
}

function tintHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = clampByte(((num >> 16) & 255) + delta);
  const g = clampByte(((num >> 8) & 255) + delta);
  const b = clampByte((num & 255) + delta);
  return `rgb(${r},${g},${b})`;
}

function buildFoliageTexture(kind: FoliageTextureKind): THREE.CanvasTexture | null {
  const size = 512;
  const pair = makeCanvas(size);
  if (!pair) return null;
  const { canvas, ctx } = pair;
  ctx.clearRect(0, 0, size, size);

  const seedMap: Record<FoliageTextureKind, number> = {
    oak: 9103,
    pine: 9209,
    willow: 9311,
    yew: 9419
  };
  const rng = mulberry32(seedMap[kind]);

  if (kind === 'oak') {
    // Organic multi-sprig rosette of ~42 overlapping lobed oak leaves with veins and sunlit olive-gold tips
    const palette = ['#284b24', '#396930', '#4f8538', '#6ca144', '#8fb856'];
    const cx = size * 0.5;
    const cy = size * 0.5;
    for (let i = 0; i < 42; i++) {
      const ringT = i < 12 ? 0.25 : i < 28 ? 0.62 : 0.92;
      const ang = (i / (i < 12 ? 12 : i < 28 ? 16 : 14)) * Math.PI * 2 + (rng() - 0.5) * 0.48;
      const dist = ringT * size * (0.24 + rng() * 0.14);
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const len = 56 + rng() * 44;
      const wid = len * (0.48 + rng() * 0.14);
      const rot = ang + (rng() - 0.5) * 0.55;
      const colIdx = Math.min(palette.length - 1, Math.floor(ringT * 2.8 + rng() * 2.2));
      const baseCol = palette[colIdx];

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);

      // Soft inner shadow backing leaf
      ctx.fillStyle = 'rgba(18, 34, 18, 0.36)';
      ctx.beginPath();
      ctx.ellipse(2, 4, len * 0.52, wid * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lobed oak leaf silhouette
      const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.55, 0);
      grad.addColorStop(0, palette[Math.max(0, colIdx - 1)]);
      grad.addColorStop(0.58, baseCol);
      grad.addColorStop(1, tintHex(baseCol, colIdx >= 3 ? 28 : 14));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len * 0.48, 0);
      ctx.quadraticCurveTo(-len * 0.28, -wid * 0.52, -len * 0.08, -wid * 0.34);
      ctx.quadraticCurveTo(len * 0.08, -wid * 0.58, len * 0.28, -wid * 0.32);
      ctx.quadraticCurveTo(len * 0.44, -wid * 0.26, len * 0.56, 0);
      ctx.quadraticCurveTo(len * 0.44, wid * 0.26, len * 0.28, wid * 0.32);
      ctx.quadraticCurveTo(len * 0.08, wid * 0.58, -len * 0.08, wid * 0.34);
      ctx.quadraticCurveTo(-len * 0.28, wid * 0.52, -len * 0.48, 0);
      ctx.closePath();
      ctx.fill();

      // Crisp midrib & side vein strokes
      ctx.strokeStyle = 'rgba(218, 232, 148, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-len * 0.42, 0);
      ctx.lineTo(len * 0.46, 0);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      for (const vx of [-0.16, 0.06, 0.24]) {
        ctx.beginPath();
        ctx.moveTo(len * vx, 0);
        ctx.lineTo(len * (vx + 0.12), -wid * 0.24);
        ctx.moveTo(len * vx, 0);
        ctx.lineTo(len * (vx + 0.12), wid * 0.24);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (kind === 'pine' || kind === 'yew') {
    const isPine = kind === 'pine';
    const dark = isPine ? '#1e4222' : '#142f26';
    const mid = isPine ? '#28542b' : '#1c3c30';
    const bright = isPine ? '#689947' : '#4e7c59';
    const twig = isPine ? '#4f3723' : '#3d2c21';
    const ox = size * 0.5;
    const oy = size * 0.86;
    const ribCount = 7;

    for (let r = 0; r < ribCount; r++) {
      const fanT = (r / (ribCount - 1)) * 2 - 1;
      const angle = -Math.PI * 0.5 + fanT * 0.92;
      const len = size * (0.68 - Math.abs(fanT) * 0.12 + rng() * 0.06);
      const ex = ox + Math.cos(angle) * len;
      const ey = oy + Math.sin(angle) * len;

      // Woody twig rib
      ctx.strokeStyle = twig;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Layered evergreen needle fans along each twig
      const needlePairs = 34;
      for (let n = 0; n < needlePairs; n++) {
        const t = 0.08 + (n / needlePairs) * 0.9;
        const bx = ox + Math.cos(angle) * (len * t);
        const by = oy + Math.sin(angle) * (len * t);
        const nLen = (36 + (1 - t * 0.45) * 44) * (0.8 + rng() * 0.36);
        for (const side of [-1, 1]) {
          const nAng = angle + side * (0.45 + rng() * 0.35);
          ctx.strokeStyle = t > 0.68 ? bright : t > 0.34 ? mid : dark;
          ctx.lineWidth = 4.2 + rng() * 2.2;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(nAng) * nLen, by + Math.sin(nAng) * nLen);
          ctx.stroke();
        }
      }
    }
    // Bright needle tip accents for Twilight rim readability
    for (let k = 0; k < 65; k++) {
      const fanT = (rng() - 0.5) * 1.9;
      const angle = -Math.PI * 0.5 + fanT;
      const d = size * (0.34 + rng() * 0.36);
      const bx = ox + Math.cos(angle) * d;
      const by = oy + Math.sin(angle) * d;
      ctx.strokeStyle = isPine ? 'rgba(148, 194, 92, 0.72)' : 'rgba(104, 162, 124, 0.66)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(angle + (rng() - 0.5) * 0.5) * 24, by + Math.sin(angle) * 24);
      ctx.stroke();
    }
  } else {
    // 'willow': cascading curtain of ~16 slender drooping shoots lined with lancet leaves
    const shoots = 16;
    const leafCols = ['#3f6331', '#547e3c', '#6c984c', '#8ab05c'];
    for (let sIdx = 0; sIdx < shoots; sIdx++) {
      const u = (sIdx + 0.5) / shoots;
      const startX = size * (0.06 + u * 0.88) + (rng() - 0.5) * 14;
      const sway = (rng() - 0.5) * 26;
      const endY = size * (0.78 + rng() * 0.19);
      const steps = 14;

      ctx.strokeStyle = '#5a6e38';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(startX, 12);
      ctx.quadraticCurveTo(startX + sway * 0.6, endY * 0.52, startX + sway, endY);
      ctx.stroke();

      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px =
          (1 - t) * (1 - t) * startX +
          2 * (1 - t) * t * (startX + sway * 0.6) +
          t * t * (startX + sway);
        const py = (1 - t) * (1 - t) * 12 + 2 * (1 - t) * t * (endY * 0.52) + t * t * endY;
        const leafLen = 28 + (1 - Math.abs(t - 0.45)) * 18;
        const leafWid = 7.5 + rng() * 3.5;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.PI * 0.5 + side * (0.28 + rng() * 0.25));
          ctx.fillStyle = leafCols[Math.min(leafCols.length - 1, Math.floor(t * 2 + rng() * 2.1))];
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(leafLen * 0.45, -leafWid, leafLen, 0);
          ctx.quadraticCurveTo(leafLen * 0.45, leafWid, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(): ProceduralTextureLibrary {
  const available = canUse2DCanvas();
  const cache = new Map<ProceduralTextureName, TextureSet>();
  const repeatCache = new Map<string, TextureSet>();
  const foliageCache = new Map<FoliageTextureKind, THREE.CanvasTexture | null>();
  const extraDisposables: THREE.Texture[] = [];
  let waterNormal: THREE.CanvasTexture | null = null;
  let waterBuilt = false;

  const builders: Record<ProceduralTextureName, () => TextureSet> = {
    cobble: buildCobbleSet,
    masonry: buildMasonrySet,
    timber: buildTimberSet,
    grass: buildGrassSet,
    dirt: buildDirtSet,
    bark: buildBarkSet,
    cow: buildCowSet,
    cowAccent: buildCowAccentSet,
    slate: buildSlateSet,
    runes: buildRunesSet,
    fabric: buildFabricSet
  };

  const get = (name: ProceduralTextureName): TextureSet => {
    if (!available) return emptySet();
    let set = cache.get(name);
    if (!set) {
      set = builders[name]();
      cache.set(name, set);
    }
    return set;
  };

  const cloneWithRepeat = (
    tex: THREE.CanvasTexture | null,
    rx: number,
    ry: number
  ): THREE.CanvasTexture | null => {
    if (!tex) return null;
    if (rx === 1 && ry === 1) return tex;
    const cloned = tex.clone();
    cloned.source = tex.source;
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(rx, ry);
    cloned.colorSpace = tex.colorSpace;
    cloned.needsUpdate = true;
    extraDisposables.push(cloned);
    return cloned;
  };

  const getRepeat = (
    name: ProceduralTextureName,
    repeatX: number,
    repeatY: number
  ): TextureSet => {
    if (repeatX === 1 && repeatY === 1) return get(name);
    const key = `${name}:${repeatX}:${repeatY}`;
    const cached = repeatCache.get(key);
    if (cached) return cached;
    const base = get(name);
    if (!base.map) return emptySet();
    const set: TextureSet = {
      map: cloneWithRepeat(base.map, repeatX, repeatY),
      bumpMap: cloneWithRepeat(base.bumpMap, repeatX, repeatY),
      normalMap: cloneWithRepeat(base.normalMap, repeatX, repeatY),
      roughnessMap: cloneWithRepeat(base.roughnessMap, repeatX, repeatY)
    };
    repeatCache.set(key, set);
    return set;
  };

  const getWaterNormal = (repeatX = 1, repeatY = 1): THREE.CanvasTexture | null => {
    if (!available) return null;
    if (!waterBuilt) {
      waterBuilt = true;
      waterNormal = buildWaterNormalMap();
    }
    if (!waterNormal) return null;
    if (repeatX === 1 && repeatY === 1) return waterNormal;
    return cloneWithRepeat(waterNormal, repeatX, repeatY);
  };

  const getFoliage = (kind: FoliageTextureKind): THREE.CanvasTexture | null => {
    if (!available) return null;
    if (foliageCache.has(kind)) return foliageCache.get(kind) ?? null;
    const tex = buildFoliageTexture(kind);
    foliageCache.set(kind, tex);
    return tex;
  };

  const dispose = (): void => {
    for (const set of cache.values()) {
      set.map?.dispose();
      set.bumpMap?.dispose();
      set.normalMap?.dispose();
      set.roughnessMap?.dispose();
    }
    cache.clear();
    repeatCache.clear();
    for (const tex of foliageCache.values()) {
      tex?.dispose();
    }
    foliageCache.clear();
    for (const tex of extraDisposables) {
      tex.dispose();
    }
    extraDisposables.length = 0;
    waterNormal?.dispose();
    waterNormal = null;
  };

  return { get, getRepeat, getWaterNormal, getFoliage, available, dispose };
}
