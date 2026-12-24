import * as THREE from 'three';

function canUse2DCanvas(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

export type StatusSplatTone = 'xp' | 'level' | 'heal' | 'loot';

interface ActiveHitsplat {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  elapsed: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
  initialY: number;
  driftSpeed: number;
}

export class HitsplatManager {
  private readonly scene: THREE.Scene;
  private hitsplats: ActiveHitsplat[] = [];

  // Overhead Player Progress Bar
  private playerBarSprite: THREE.Sprite | null = null;
  private playerBarCanvas: HTMLCanvasElement | null = null;
  private playerBarCtx: CanvasRenderingContext2D | null = null;
  private playerBarTexture: THREE.CanvasTexture | null = null;

  // Overhead Enemy Health Bar
  private enemyBarSprite: THREE.Sprite | null = null;
  private enemyBarCanvas: HTMLCanvasElement | null = null;
  private enemyBarCtx: CanvasRenderingContext2D | null = null;
  private enemyBarTexture: THREE.CanvasTexture | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.initOverheadBars();
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  }

  private initOverheadBars(): void {
    if (!canUse2DCanvas()) return;

    // Player Task Progress Bar (high-contrast crisp resolution for 844x390 landscape)
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 360;
    pCanvas.height = 88;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      this.playerBarCanvas = pCanvas;
      this.playerBarCtx = pCtx;
      this.playerBarTexture = new THREE.CanvasTexture(pCanvas);
      this.playerBarTexture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: this.playerBarTexture,
        transparent: true,
        depthTest: false
      });
      this.playerBarSprite = new THREE.Sprite(mat);
      this.playerBarSprite.scale.set(2.75, 0.67, 1.0);
      this.playerBarSprite.visible = false;
      this.playerBarSprite.renderOrder = 950;
      this.scene.add(this.playerBarSprite);
    }

    // Enemy Health Bar
    const eCanvas = document.createElement('canvas');
    eCanvas.width = 360;
    eCanvas.height = 92;
    const eCtx = eCanvas.getContext('2d');
    if (eCtx) {
      this.enemyBarCanvas = eCanvas;
      this.enemyBarCtx = eCtx;
      this.enemyBarTexture = new THREE.CanvasTexture(eCanvas);
      this.enemyBarTexture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: this.enemyBarTexture,
        transparent: true,
        depthTest: false
      });
      this.enemyBarSprite = new THREE.Sprite(mat);
      this.enemyBarSprite.scale.set(2.85, 0.73, 1.0);
      this.enemyBarSprite.visible = false;
      this.enemyBarSprite.renderOrder = 950;
      this.scene.add(this.enemyBarSprite);
    }
  }

  /**
   * Spawns a floating hitsplat shield at target world position.
   */
  public spawnHitsplat(position: THREE.Vector3, amount: number | string, isHit: boolean): void {
    if (!canUse2DCanvas()) return;

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.drawShieldHitsplat(ctx, String(amount), isHit);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(material);

    // Random slight jitter in X/Z to stack distinct hits clearly below/beside overhead HP bars
    const jitterX = (Math.random() - 0.5) * 0.72;
    const jitterZ = (Math.random() - 0.5) * 0.25;
    const startY = position.y + 1.32 + Math.random() * 0.14;

    sprite.position.set(position.x + jitterX, startY, position.z + jitterZ);
    sprite.scale.set(0.25, 0.25, 1.0);
    sprite.renderOrder = 999;

    this.scene.add(sprite);
    this.hitsplats.push({
      sprite,
      texture,
      elapsed: 0,
      duration: 1.35,
      baseScaleX: 1.25,
      baseScaleY: 1.25,
      initialY: startY,
      driftSpeed: 0.78
    });
  }

  /**
   * Spawns a floating pill/ribbon status badge for XP gains, level ups, heals, or loot.
   */
  public spawnStatusSplat(position: THREE.Vector3, text: string, tone: StatusSplatTone): void {
    if (!canUse2DCanvas()) return;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.drawStatusBadge(ctx, canvas.width, canvas.height, text, tone);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(material);

    const jitterX = (Math.random() - 0.5) * 0.5;
    const yOffset = tone === 'level' ? 2.6 : 2.15 + Math.random() * 0.2;
    const startY = position.y + yOffset;

    sprite.position.set(position.x + jitterX, startY, position.z);
    const scaleX = tone === 'level' ? 2.5 : 1.9;
    const scaleY = scaleX * (canvas.height / canvas.width);
    sprite.scale.set(scaleX * 0.35, scaleY * 0.35, 1.0);
    sprite.renderOrder = tone === 'level' ? 1002 : 995;

    this.scene.add(sprite);
    this.hitsplats.push({
      sprite,
      texture,
      elapsed: 0,
      duration: tone === 'level' ? 1.85 : 1.35,
      baseScaleX: scaleX,
      baseScaleY: scaleY,
      initialY: startY,
      driftSpeed: tone === 'level' ? 0.72 : 0.85
    });
  }

  private drawStatusBadge(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    text: string,
    tone: StatusSplatTone
  ): void {
    ctx.clearRect(0, 0, w, h);

    const palettes: Record<
      StatusSplatTone,
      { top: string; bot: string; border: string; text: string; glow: string }
    > = {
      xp: {
        top: 'rgba(68, 48, 12, 0.94)',
        bot: 'rgba(34, 24, 8, 0.94)',
        border: '#facc15',
        text: '#fef08a',
        glow: 'rgba(250, 204, 21, 0.4)'
      },
      level: {
        top: 'rgba(130, 86, 12, 0.96)',
        bot: 'rgba(56, 32, 6, 0.96)',
        border: '#fde047',
        text: '#fffbeb',
        glow: 'rgba(253, 224, 71, 0.65)'
      },
      heal: {
        top: 'rgba(14, 74, 46, 0.94)',
        bot: 'rgba(8, 38, 24, 0.94)',
        border: '#4ade80',
        text: '#dcfce7',
        glow: 'rgba(74, 222, 128, 0.42)'
      },
      loot: {
        top: 'rgba(82, 46, 14, 0.94)',
        bot: 'rgba(40, 22, 8, 0.94)',
        border: '#f59e0b',
        text: '#fde68a',
        glow: 'rgba(245, 158, 11, 0.42)'
      }
    };

    const pal = palettes[tone];
    const padX = tone === 'level' ? 10 : 24;
    const padY = 12;
    const pillW = w - padX * 2;
    const pillH = h - padY * 2;

    // Soft outer glow
    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = tone === 'level' ? 16 : 10;

    const grad = ctx.createLinearGradient(0, padY, 0, padY + pillH);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(1, pal.bot);

    ctx.beginPath();
    this.drawRoundedRect(ctx, padX, padY, pillW, pillH, pillH / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = tone === 'level' ? 4 : 3;
    ctx.strokeStyle = pal.border;
    ctx.stroke();
    ctx.restore();

    // Inner sheen highlight for level-up ribbon
    if (tone === 'level') {
      ctx.beginPath();
      this.drawRoundedRect(ctx, padX + 8, padY + 5, pillW - 16, pillH * 0.34, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = tone === 'level' ? 30 : text.length > 14 ? 22 : 26;
    ctx.font = `bold ${fontSize}px Georgia, "Palatino Linotype", serif`;

    ctx.fillStyle = '#090705';
    ctx.fillText(text, w / 2 + 1.5, h / 2 + 2);
    ctx.fillStyle = pal.text;
    ctx.fillText(text, w / 2, h / 2 + 0.5);
  }

  private drawShieldHitsplat(ctx: CanvasRenderingContext2D, text: string, isHit: boolean): void {
    ctx.clearRect(0, 0, 128, 128);

    // Path for classic medieval heater shield
    ctx.beginPath();
    ctx.moveTo(64, 10);
    ctx.lineTo(112, 28);
    ctx.quadraticCurveTo(114, 82, 64, 118);
    ctx.quadraticCurveTo(14, 82, 16, 28);
    ctx.closePath();

    // Shield background gradient
    const grad = ctx.createLinearGradient(16, 10, 112, 118);
    if (isHit) {
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(0.5, '#b91c1c');
      grad.addColorStop(1, '#7f1d1d');
    } else {
      grad.addColorStop(0, '#60a5fa');
      grad.addColorStop(0.5, '#2563eb');
      grad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Shield rim border
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = isHit ? '#fde047' : '#e2e8f0';
    ctx.stroke();

    // Inner subtle highlight line
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.moveTo(64, 16);
    ctx.lineTo(106, 32);
    ctx.quadraticCurveTo(108, 80, 64, 112);
    ctx.quadraticCurveTo(20, 80, 22, 32);
    ctx.closePath();
    ctx.stroke();

    // Text formatting
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = text.length >= 4
      ? 'bold 31px "Cinzel", Georgia, "Times New Roman", serif'
      : 'bold 46px "Cinzel", Georgia, "Times New Roman", serif';

    // Drop shadow
    ctx.fillStyle = '#000000';
    ctx.fillText(text, 65.5, 62.5);
    ctx.fillText(text, 62.5, 59.5);

    // Main text
    ctx.fillStyle = isHit ? '#ffffff' : '#f8fafc';
    ctx.fillText(text, 64, 61);
  }

  /**
   * Updates player overhead progress bar during gathering or artisan tasks.
   */
  public updatePlayerProgress(
    playerPos: THREE.Vector3,
    active: boolean,
    label: string,
    ticksElapsed: number,
    ticksRequired: number
  ): void {
    if (!this.playerBarSprite || !this.playerBarCtx || !this.playerBarCanvas || !this.playerBarTexture) {
      return;
    }

    if (!active || ticksRequired <= 0) {
      this.playerBarSprite.visible = false;
      return;
    }

    this.playerBarSprite.visible = true;
    this.playerBarSprite.position.set(playerPos.x, playerPos.y + 2.75, playerPos.z);

    const fraction = Math.max(0, Math.min(1, ticksElapsed / ticksRequired));
    const ctx = this.playerBarCtx;
    const w = this.playerBarCanvas.width;
    const h = this.playerBarCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark pill container
    ctx.fillStyle = 'rgba(18, 14, 18, 0.94)';
    ctx.beginPath();
    this.drawRoundedRect(ctx, 6, 5, w - 12, h - 10, 14);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#e8c474';
    ctx.stroke();

    // Progress bar fill
    const innerX = 18;
    const innerY = 48;
    const innerW = w - 36;
    const innerH = 26;

    ctx.fillStyle = '#18211b';
    ctx.beginPath();
    this.drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 8);
    ctx.fill();

    if (fraction > 0) {
      const fillW = Math.max(10, innerW * fraction);
      const fillGrad = ctx.createLinearGradient(innerX, 0, innerX + fillW, 0);
      fillGrad.addColorStop(0, '#059669');
      fillGrad.addColorStop(1, '#34d399');
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      this.drawRoundedRect(ctx, innerX, innerY, fillW, innerH, 8);
      ctx.fill();
    }

    // Concise punchy label text
    const shortLabel = label.length > 12 ? label.split(' ').slice(-1)[0] : label;
    const displayText = `${shortLabel} ${ticksElapsed}/${ticksRequired}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#090705';
    ctx.fillText(displayText, w / 2 + 1.5, 13.5);
    ctx.fillStyle = '#fdf4df';
    ctx.fillText(displayText, w / 2, 12);

    this.playerBarTexture.needsUpdate = true;
  }

  /**
   * Updates enemy overhead health bar during combat.
   */
  public updateEnemyHealth(
    enemyPos: THREE.Vector3,
    active: boolean,
    enemyName: string,
    currentHp: number,
    maxHp: number,
    yOffset = 2.62
  ): void {
    if (!this.enemyBarSprite || !this.enemyBarCtx || !this.enemyBarCanvas || !this.enemyBarTexture) {
      return;
    }

    if (!active || maxHp <= 0 || currentHp <= 0) {
      this.enemyBarSprite.visible = false;
      return;
    }

    this.enemyBarSprite.visible = true;
    this.enemyBarSprite.position.set(enemyPos.x, enemyPos.y + yOffset, enemyPos.z);

    const fraction = Math.max(0, Math.min(1, currentHp / maxHp));
    const ctx = this.enemyBarCtx;
    const w = this.enemyBarCanvas.width;
    const h = this.enemyBarCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark pill container
    ctx.fillStyle = 'rgba(24, 14, 16, 0.95)';
    ctx.beginPath();
    this.drawRoundedRect(ctx, 6, 5, w - 12, h - 10, 14);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();

    // HP Bar Fill
    const innerX = 18;
    const innerY = 50;
    const innerW = w - 36;
    const innerH = 28;

    ctx.fillStyle = '#2d1414';
    ctx.beginPath();
    this.drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 8);
    ctx.fill();

    if (fraction > 0) {
      const fillW = Math.max(10, innerW * fraction);
      const fillGrad = ctx.createLinearGradient(innerX, 0, innerX + fillW, 0);
      if (fraction > 0.45) {
        fillGrad.addColorStop(0, '#16a34a');
        fillGrad.addColorStop(1, '#4ade80');
      } else if (fraction > 0.2) {
        fillGrad.addColorStop(0, '#d97706');
        fillGrad.addColorStop(1, '#fbbf24');
      } else {
        fillGrad.addColorStop(0, '#b91c1c');
        fillGrad.addColorStop(1, '#f87171');
      }
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      this.drawRoundedRect(ctx, innerX, innerY, fillW, innerH, 8);
      ctx.fill();
    }

    // Concise punchy enemy Name & HP text
    const shortName = enemyName.length > 10 ? enemyName.split(' ').slice(-1)[0] : enemyName;
    const displayText = `${shortName} ${currentHp}/${maxHp}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 29px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#090705';
    ctx.fillText(displayText, w / 2 + 1.5, 13.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(displayText, w / 2, 12);

    this.enemyBarTexture.needsUpdate = true;
  }

  /**
   * Frame update: animates floating splats (bounce, upward drift, fade).
   */
  public update(deltaSeconds: number): void {
    const alive: ActiveHitsplat[] = [];

    for (const splat of this.hitsplats) {
      splat.elapsed += deltaSeconds;
      const progress = splat.elapsed / splat.duration;

      if (progress >= 1.0) {
        this.scene.remove(splat.sprite);
        splat.sprite.material.dispose();
        splat.texture.dispose();
        continue;
      }

      // Scale bounce: starts at 0.35, pops to 1.28 at t=0.12, settles to 1.0 at t=0.26
      let mult = 1.0;
      if (splat.elapsed < 0.12) {
        mult = 0.35 + (splat.elapsed / 0.12) * 0.93;
      } else if (splat.elapsed < 0.26) {
        const t = (splat.elapsed - 0.12) / 0.14;
        mult = 1.28 - t * 0.28;
      }
      splat.sprite.scale.set(splat.baseScaleX * mult, splat.baseScaleY * mult, 1.0);

      // Upward drift
      splat.sprite.position.y = splat.initialY + splat.elapsed * splat.driftSpeed;

      // Fade out in last 40% of duration
      if (progress > 0.6) {
        const fade = 1.0 - (progress - 0.6) / 0.4;
        splat.sprite.material.opacity = Math.max(0, fade);
      }

      alive.push(splat);
    }

    this.hitsplats = alive;
  }

  public dispose(): void {
    for (const splat of this.hitsplats) {
      this.scene.remove(splat.sprite);
      splat.sprite.material.dispose();
      splat.texture.dispose();
    }
    this.hitsplats = [];

    if (this.playerBarSprite) {
      this.scene.remove(this.playerBarSprite);
      this.playerBarSprite.material.dispose();
      this.playerBarTexture?.dispose();
    }
    if (this.enemyBarSprite) {
      this.scene.remove(this.enemyBarSprite);
      this.enemyBarSprite.material.dispose();
      this.enemyBarTexture?.dispose();
    }
  }
}
