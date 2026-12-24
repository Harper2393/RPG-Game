import * as THREE from 'three';

export interface TextureSet {
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
}

export type ProceduralTextureName =
  | 'cobble'
  | 'masonry'
  | 'timber'
  | 'grass'
  | 'bark'
  | 'slate';

export interface ProceduralTextureLibrary {
  get(name: ProceduralTextureName): TextureSet;
  getRepeat(name: ProceduralTextureName, repeatX: number, repeatY: number): TextureSet;
  getWaterNormal(repeatX?: number, repeatY?: number): THREE.CanvasTexture | null;
  readonly available: boolean;
  dispose(): void;
}

const TEX_SIZE = 512;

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
  return { map: null, bumpMap: null, roughnessMap: null };
}

function paintWrapped(
  _ctx: CanvasRenderingContext2D,
  size: number,
  drawFn: (ox: number, oy: number) => void
): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      drawFn(ox, oy);
    }
  }
}

function buildCobbleSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(1013);

  // Dark recessed mortar base
  cMap.ctx.fillStyle = '#2d2823';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#1d1d1d';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#eaeaea';
  cRough.ctx.fillRect(0, 0, s, s);

  // Moss laced along mortar cracks
  for (let i = 0; i < 240; i++) {
    const mx = rng() * s;
    const my = rng() * s;
    const mr = 8 + rng() * 18;
    const col = rng() > 0.45 ? 'rgba(63, 99, 49, 0.55)' : 'rgba(87, 125, 62, 0.42)';
    paintWrapped(cMap.ctx, s, (ox, oy) => {
      if (mx + ox < -mr || mx + ox > s + mr || my + oy < -mr || my + oy > s + mr) return;
      cMap.ctx.fillStyle = col;
      cMap.ctx.beginPath();
      cMap.ctx.arc(mx + ox, my + oy, mr, 0, Math.PI * 2);
      cMap.ctx.fill();
    });
  }

  const palette = ['#74675b', '#88796a', '#5d534a', '#7c6d5f', '#6b6055', '#8f7f6d'];
  const rows = 8;
  const cols = 6;
  const rowH = s / rows;
  const colW = s / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.48);
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * colW + offset + (rng() - 0.5) * 10;
      const cy = (r + 0.5) * rowH + (rng() - 0.5) * 6;
      const w = colW * (0.76 + rng() * 0.14);
      const h = rowH * (0.74 + rng() * 0.15);
      const rad = 9 + rng() * 7;
      const baseColor = palette[Math.floor(rng() * palette.length)];
      const shadeShift = (rng() - 0.5) * 20;
      const bumpVal = clampByte(168 + shadeShift);
      const roughVal = clampByte(168 + (rng() - 0.5) * 32);

      paintWrapped(cMap.ctx, s, (ox, oy) => {
        const px = cx + ox;
        const py = cy + oy;
        if (px + w < 0 || px - w > s || py + h < 0 || py - h > s) return;
        const x0 = px - w / 2;
        const y0 = py - h / 2;

        // Ambient shadow rim
        cMap.ctx.fillStyle = 'rgba(20, 16, 14, 0.55)';
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0 - 2, y0 - 1, w + 4, h + 4, rad + 2);
        cMap.ctx.fill();

        // Main paver body
        const grad = cMap.ctx.createLinearGradient(x0, y0, x0 + w * 0.4, y0 + h);
        grad.addColorStop(0, tintHex(baseColor, 18));
        grad.addColorStop(0.65, baseColor);
        grad.addColorStop(1, tintHex(baseColor, -22));
        cMap.ctx.fillStyle = grad;
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0, y0, w, h, rad);
        cMap.ctx.fill();

        // Warm bevel highlight on top-left lip
        cMap.ctx.strokeStyle = 'rgba(232, 212, 184, 0.25)';
        cMap.ctx.lineWidth = 2.2;
        cMap.ctx.beginPath();
        drawRoundRect(cMap.ctx, x0 + 2, y0 + 2, w - 4, h - 4, Math.max(2, rad - 2));
        cMap.ctx.stroke();

        // Occasional tiny moss creep on stone edge
        if (rng() > 0.62) {
          cMap.ctx.fillStyle = 'rgba(87, 125, 62, 0.36)';
          cMap.ctx.beginPath();
          cMap.ctx.arc(x0 + rng() * w, y0 + h - 3, 4 + rng() * 6, 0, Math.PI * 2);
          cMap.ctx.fill();
        }

        // Bump
        cBump.ctx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        cBump.ctx.beginPath();
        drawRoundRect(cBump.ctx, x0, y0, w, h, rad);
        cBump.ctx.fill();
        cBump.ctx.strokeStyle = 'rgb(225,225,225)';
        cBump.ctx.lineWidth = 3;
        cBump.ctx.stroke();

        // Roughness
        cRough.ctx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
        cRough.ctx.beginPath();
        drawRoundRect(cRough.ctx, x0, y0, w, h, rad);
        cRough.ctx.fill();
      });
    }
  }

  // Fine mineral speckles
  for (let i = 0; i < 1600; i++) {
    const sx = rng() * s;
    const sy = rng() * s;
    const a = 0.08 + rng() * 0.14;
    cMap.ctx.fillStyle = rng() > 0.5 ? `rgba(255,245,225,${a})` : `rgba(25,20,16,${a})`;
    cMap.ctx.fillRect(sx, sy, 2, 2);
  }

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildMasonrySet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(2027);

  cMap.ctx.fillStyle = '#332d2a';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#242424';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#e5e5e5';
  cRough.ctx.fillRect(0, 0, s, s);

  const ashlarPalette = ['#6f665f', '#7a7067', '#615953', '#81776e', '#58514d', '#68615c'];
  const rows = 8;
  const cols = 4;
  const rowH = s / rows;
  const colW = s / cols;
  const mortar = 5;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + mortar * 0.5;
      const by = r * rowH + mortar * 0.5;
      const bw = colW - mortar;
      const bh = rowH - mortar;
      const base = ashlarPalette[Math.floor(rng() * ashlarPalette.length)];
      const bumpV = clampByte(155 + (rng() - 0.5) * 45);
      const roughV = clampByte(185 + (rng() - 0.5) * 35);

      const grad = cMap.ctx.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, tintHex(base, 14));
      grad.addColorStop(0.7, base);
      grad.addColorStop(1, tintHex(base, -18));

      cMap.ctx.fillStyle = grad;
      cMap.ctx.fillRect(bx, by, bw, bh);

      // Chipped stone edge highlight + shadow
      cMap.ctx.fillStyle = 'rgba(235, 224, 206, 0.16)';
      cMap.ctx.fillRect(bx + 2, by + 2, bw - 4, 3);
      cMap.ctx.fillStyle = 'rgba(20, 18, 16, 0.25)';
      cMap.ctx.fillRect(bx, by + bh - 4, bw, 4);

      // Chisel striations
      for (let k = 0; k < 10; k++) {
        const lx = bx + 6 + rng() * (bw - 12);
        const ly = by + 6 + rng() * (bh - 12);
        cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,235,0.06)' : 'rgba(18,16,15,0.08)';
        cMap.ctx.fillRect(lx, ly, 12 + rng() * 18, 2);
      }

      cBump.ctx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      cBump.ctx.fillRect(bx, by, bw, bh);
      cRough.ctx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      cRough.ctx.fillRect(bx, by, bw, bh);
    }
  }

  // Subtle vertical dampness / moss weathering streaks
  for (let i = 0; i < 42; i++) {
    const sx = rng() * s;
    const sy = rng() * s;
    const sh = 40 + rng() * 120;
    const sw = 6 + rng() * 18;
    const isMoss = rng() > 0.6;
    const g = cMap.ctx.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, isMoss ? 'rgba(63,99,49,0)' : 'rgba(25,22,20,0)');
    g.addColorStop(0.5, isMoss ? 'rgba(63,99,49,0.22)' : 'rgba(25,22,20,0.18)');
    g.addColorStop(1, isMoss ? 'rgba(63,99,49,0)' : 'rgba(25,22,20,0)');
    cMap.ctx.fillStyle = g;
    cMap.ctx.fillRect(sx, sy, sw, sh);
  }

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildTimberSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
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
    const rBase = clampByte(192 + (rng() - 0.5) * 25);
    cRough.ctx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    cRough.ctx.fillRect(0, y0, s, plankH);

    // Flowing horizontal wood grain fibers
    for (let g = 0; g < 26; g++) {
      const gy = y0 + (g / 26) * plankH;
      const freq = (1 + Math.floor(rng() * 3)) * Math.PI * 2;
      const amp = 1.5 + rng() * 3.8;
      const phase = rng() * Math.PI * 2;
      cMap.ctx.strokeStyle = g % 3 === 0 ? 'rgba(42, 24, 12, 0.28)' : 'rgba(176, 128, 78, 0.16)';
      cMap.ctx.lineWidth = 1.2 + rng() * 1.6;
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

      cBump.ctx.strokeStyle = g % 3 === 0 ? 'rgba(95,95,95,0.45)' : 'rgba(190,190,190,0.28)';
      cBump.ctx.lineWidth = 1.2;
      cBump.ctx.stroke();
    }

    // Occasional knot
    if (rng() > 0.35) {
      const kx = 60 + rng() * (s - 120);
      const ky = y0 + 22 + rng() * (plankH - 44);
      cMap.ctx.strokeStyle = 'rgba(38, 22, 10, 0.45)';
      cMap.ctx.lineWidth = 2;
      for (let r = 3; r <= 12; r += 3.5) {
        cMap.ctx.beginPath();
        cMap.ctx.ellipse(kx, ky, r * 1.7, r * 0.85, 0, 0, Math.PI * 2);
        cMap.ctx.stroke();
      }
    }

    // Plank seam + bevel
    cMap.ctx.fillStyle = '#26170d';
    cMap.ctx.fillRect(0, y0, s, 3);
    cMap.ctx.fillStyle = 'rgba(220, 178, 126, 0.18)';
    cMap.ctx.fillRect(0, y0 + 3, s, 2);
    cBump.ctx.fillStyle = '#181818';
    cBump.ctx.fillRect(0, y0, s, 4);

    // Wrought-iron nails near cross-joint
    const seamX = Math.floor(((p * 173 + 90) % (s - 80)) + 40);
    cMap.ctx.fillStyle = '#2b1a0f';
    cMap.ctx.fillRect(seamX, y0 + 3, 2, plankH - 3);
    for (const nx of [seamX - 10, seamX + 12]) {
      for (const ny of [y0 + 18, y0 + plankH - 18]) {
        cMap.ctx.fillStyle = '#1e2026';
        cMap.ctx.beginPath();
        cMap.ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        cMap.ctx.fill();
        cMap.ctx.fillStyle = '#6c727d';
        cMap.ctx.beginPath();
        cMap.ctx.arc(nx - 0.8, ny - 0.8, 1.1, 0, Math.PI * 2);
        cMap.ctx.fill();
        cBump.ctx.fillStyle = '#ececec';
        cBump.ctx.beginPath();
        cBump.ctx.arc(nx, ny, 3.4, 0, Math.PI * 2);
        cBump.ctx.fill();
      }
    }
  }

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildGrassSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(4099);

  // Neutral-bright stylized turf base so vertexColors multiply cleanly without turning dark!
  cMap.ctx.fillStyle = '#9aa883';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#7c7c7c';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#d8d8d8';
  cRough.ctx.fillRect(0, 0, s, s);

  // Soft painterly patches (cool twilight shadow pockets & warm olive-gold sunlit patches)
  for (let i = 0; i < 160; i++) {
    const px = rng() * s;
    const py = rng() * s;
    const pr = 22 + rng() * 44;
    const tone = i % 3 === 0 ? 'rgba(62, 92, 62, 0.22)' : i % 3 === 1 ? 'rgba(138, 174, 92, 0.24)' : 'rgba(92, 130, 72, 0.20)';
    paintWrapped(cMap.ctx, s, (ox, oy) => {
      if (px + ox < -pr || px + ox > s + pr || py + oy < -pr || py + oy > s + pr) return;
      cMap.ctx.fillStyle = tone;
      cMap.ctx.beginPath();
      cMap.ctx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
      cMap.ctx.fill();
    });
  }

  // Stylized painterly grass blade strokes (tiled seamlessly)
  const strokePalette = ['#5e8a45', '#78a653', '#496e3c', '#98b962', '#3d5a3b', '#b2c872'];
  for (let i = 0; i < 2400; i++) {
    const bx = rng() * s;
    const by = rng() * s;
    const len = 10 + rng() * 18;
    const sway = (rng() - 0.5) * 9;
    const col = strokePalette[Math.floor(rng() * strokePalette.length)];
    const w = 1.6 + rng() * 2.2;
    const bumpShade = clampByte(120 + rng() * 115);

    paintWrapped(cMap.ctx, s, (ox, oy) => {
      const px = bx + ox;
      const py = by + oy;
      if (px < -24 || px > s + 24 || py < -24 || py > s + 24) return;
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

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildBarkSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(5107);

  cMap.ctx.fillStyle = '#4a3322';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#606060';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#e8e8e8';
  cRough.ctx.fillRect(0, 0, s, s);

  // Vertical gnarled furrows
  for (let i = 0; i < 120; i++) {
    const x0 = (i / 120) * s + (rng() - 0.5) * 6;
    const width = 4 + rng() * 10;
    const isRidge = i % 2 === 0;
    const col = isRidge ? (rng() > 0.5 ? '#61452f' : '#583f2b') : '#2e1f14';
    const bCol = isRidge ? 'rgb(198,198,198)' : 'rgb(42,42,42)';
    const phase = rng() * Math.PI * 2;
    const freq = (1 + Math.floor(rng() * 2)) * Math.PI * 2;

    cMap.ctx.strokeStyle = col;
    cMap.ctx.lineWidth = width;
    cMap.ctx.beginPath();
    cBump.ctx.strokeStyle = bCol;
    cBump.ctx.lineWidth = width;
    cBump.ctx.beginPath();
    for (let y = 0; y <= s; y += 16) {
      const x = x0 + Math.sin((y / s) * freq + phase) * 5.5;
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

  // Mossy flecks nestled in bark ridges
  for (let i = 0; i < 85; i++) {
    const mx = rng() * s;
    const my = rng() * s;
    const r = 4 + rng() * 10;
    cMap.ctx.fillStyle = rng() > 0.5 ? 'rgba(67, 102, 52, 0.48)' : 'rgba(96, 128, 66, 0.34)';
    cMap.ctx.beginPath();
    cMap.ctx.ellipse(mx, my, r * 0.65, r * 1.35, 0, 0, Math.PI * 2);
    cMap.ctx.fill();
  }

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildSlateSet(): TextureSet {
  const cMap = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();
  if (!cMap || !cBump || !cRough) return emptySet();

  const s = TEX_SIZE;
  const rng = mulberry32(6133);

  cMap.ctx.fillStyle = '#252134';
  cMap.ctx.fillRect(0, 0, s, s);
  cBump.ctx.fillStyle = '#282828';
  cBump.ctx.fillRect(0, 0, s, s);
  cRough.ctx.fillStyle = '#c8c8c8';
  cRough.ctx.fillRect(0, 0, s, s);

  const slatePalette = ['#423b56', '#534b68', '#2f2a40', '#4b4360', '#39334d'];
  const rows = 10;
  const cols = 8;
  const rowH = s / rows;
  const colW = s / cols;

  for (let r = rows; r >= -1; r--) {
    const offset = (wrapInt(r, 2)) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx = c * colW + offset + colW * 0.5;
      const ty = r * rowH;
      const w = colW * 1.04;
      const h = rowH * 1.24;
      const base = slatePalette[Math.floor(rng() * slatePalette.length)];
      const bumpV = clampByte(150 + (rng() - 0.5) * 35);
      const roughV = clampByte(142 + (rng() - 0.5) * 32);

      const drawScallop = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, ty);
        ctx.lineTo(cx + w / 2, ty);
        ctx.lineTo(cx + w / 2, ty + h * 0.62);
        ctx.quadraticCurveTo(cx, ty + h * 1.15, cx - w / 2, ty + h * 0.62);
        ctx.closePath();
      };

      // Shadow under scallop lip
      cMap.ctx.save();
      cMap.ctx.translate(0, 4);
      drawScallop(cMap.ctx);
      cMap.ctx.fillStyle = 'rgba(12, 10, 20, 0.52)';
      cMap.ctx.fill();
      cMap.ctx.restore();

      const grad = cMap.ctx.createLinearGradient(cx, ty, cx, ty + h);
      grad.addColorStop(0, tintHex(base, -12));
      grad.addColorStop(0.55, base);
      grad.addColorStop(1, tintHex(base, 22));
      drawScallop(cMap.ctx);
      cMap.ctx.fillStyle = grad;
      cMap.ctx.fill();

      cMap.ctx.strokeStyle = 'rgba(168, 160, 204, 0.25)';
      cMap.ctx.lineWidth = 1.6;
      cMap.ctx.stroke();

      drawScallop(cBump.ctx);
      cBump.ctx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      cBump.ctx.fill();
      cBump.ctx.strokeStyle = '#ececec';
      cBump.ctx.lineWidth = 1.6;
      cBump.ctx.stroke();

      drawScallop(cRough.ctx);
      cRough.ctx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      cRough.ctx.fill();
    }
  }

  return {
    map: finalizeTexture(cMap.canvas, true),
    bumpMap: finalizeTexture(cBump.canvas, false),
    roughnessMap: finalizeTexture(cRough.canvas, false)
  };
}

function buildWaterNormalMap(): THREE.CanvasTexture | null {
  // 256px heightfield upscaled smoothly into 512px normal canvas is crisp and very fast at boot
  const size = 256;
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
  const strength = 5.4;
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

export function createProceduralTextures(): ProceduralTextureLibrary {
  const available = canUse2DCanvas();
  const cache = new Map<ProceduralTextureName, TextureSet>();
  const extraDisposables: THREE.Texture[] = [];
  let waterNormal: THREE.CanvasTexture | null = null;
  let waterBuilt = false;

  const builders: Record<ProceduralTextureName, () => TextureSet> = {
    cobble: buildCobbleSet,
    masonry: buildMasonrySet,
    timber: buildTimberSet,
    grass: buildGrassSet,
    bark: buildBarkSet,
    slate: buildSlateSet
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
    const cloned = tex.clone();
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
    const base = get(name);
    if (!base.map) return emptySet();
    return {
      map: cloneWithRepeat(base.map, repeatX, repeatY),
      bumpMap: cloneWithRepeat(base.bumpMap, repeatX, repeatY),
      roughnessMap: cloneWithRepeat(base.roughnessMap, repeatX, repeatY)
    };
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

  const dispose = (): void => {
    for (const set of cache.values()) {
      set.map?.dispose();
      set.bumpMap?.dispose();
      set.roughnessMap?.dispose();
    }
    cache.clear();
    for (const tex of extraDisposables) {
      tex.dispose();
    }
    extraDisposables.length = 0;
    waterNormal?.dispose();
    waterNormal = null;
  };

  return { get, getRepeat, getWaterNormal, available, dispose };
}
