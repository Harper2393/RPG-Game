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

interface ActiveHitsplat {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  elapsed: number;
  duration: number;
  baseScale: number;
  initialY: number;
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

  private initOverheadBars(): void {
    if (!canUse2DCanvas()) return;

    // Player Task Progress Bar
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 256;
    pCanvas.height = 48;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      this.playerBarCanvas = pCanvas;
      this.playerBarCtx = pCtx;
      this.playerBarTexture = new THREE.CanvasTexture(pCanvas);
      const mat = new THREE.SpriteMaterial({
        map: this.playerBarTexture,
        transparent: true,
        depthTest: false
      });
      this.playerBarSprite = new THREE.Sprite(mat);
      this.playerBarSprite.scale.set(1.4, 0.28, 1.0);
      this.playerBarSprite.visible = false;
      this.playerBarSprite.renderOrder = 950;
      this.scene.add(this.playerBarSprite);
    }

    // Enemy Health Bar
    const eCanvas = document.createElement('canvas');
    eCanvas.width = 256;
    eCanvas.height = 54;
    const eCtx = eCanvas.getContext('2d');
    if (eCtx) {
      this.enemyBarCanvas = eCanvas;
      this.enemyBarCtx = eCtx;
      this.enemyBarTexture = new THREE.CanvasTexture(eCanvas);
      const mat = new THREE.SpriteMaterial({
        map: this.enemyBarTexture,
        transparent: true,
        depthTest: false
      });
      this.enemyBarSprite = new THREE.Sprite(mat);
      this.enemyBarSprite.scale.set(1.5, 0.32, 1.0);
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
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(material);

    // Random slight jitter in X/Z to stack distinct hits
    const jitterX = (Math.random() - 0.5) * 0.45;
    const jitterZ = (Math.random() - 0.5) * 0.25;
    const startY = position.y + 1.8 + Math.random() * 0.2;

    sprite.position.set(position.x + jitterX, startY, position.z + jitterZ);
    sprite.scale.set(0.2, 0.2, 1.0);
    sprite.renderOrder = 999;

    this.scene.add(sprite);
    this.hitsplats.push({
      sprite,
      texture,
      elapsed: 0,
      duration: 1.15,
      baseScale: 0.9,
      initialY: startY
    });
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
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(0.5, '#b91c1c');
      grad.addColorStop(1, '#7f1d1d');
    } else {
      grad.addColorStop(0, '#3b82f6');
      grad.addColorStop(0.5, '#2563eb');
      grad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Shield rim border
    ctx.lineWidth = 5;
    ctx.strokeStyle = isHit ? '#fde047' : '#e2e8f0';
    ctx.stroke();

    // Inner subtle highlight line
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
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
    ctx.font = 'bold 42px "Cinzel", "Georgia", "Times New Roman", serif';

    // Drop shadow
    ctx.fillStyle = '#000000';
    ctx.fillText(text, 65, 62);
    ctx.fillText(text, 63, 60);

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
    this.playerBarSprite.position.set(playerPos.x, playerPos.y + 2.25, playerPos.z);

    const fraction = Math.max(0, Math.min(1, ticksElapsed / ticksRequired));
    const ctx = this.playerBarCtx;
    const w = this.playerBarCanvas.width;
    const h = this.playerBarCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark pill container
    ctx.fillStyle = 'rgba(18, 14, 12, 0.88)';
    ctx.beginPath();
    ctx.roundRect(8, 6, w - 16, h - 12, 8);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#d4af37';
    ctx.stroke();

    // Progress bar fill
    const innerX = 14;
    const innerY = 24;
    const innerW = w - 28;
    const innerH = 14;

    ctx.fillStyle = '#1e241c';
    ctx.fillRect(innerX, innerY, innerW, innerH);

    if (fraction > 0) {
      const fillW = Math.max(4, innerW * fraction);
      const fillGrad = ctx.createLinearGradient(innerX, 0, innerX + fillW, 0);
      fillGrad.addColorStop(0, '#10b981');
      fillGrad.addColorStop(1, '#34d399');
      ctx.fillStyle = fillGrad;
      ctx.fillRect(innerX, innerY, fillW, innerH);
    }

    // Label text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#f5e8cf';
    ctx.fillText(`${label} (${ticksElapsed}/${ticksRequired})`, w / 2, 8);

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
    maxHp: number
  ): void {
    if (!this.enemyBarSprite || !this.enemyBarCtx || !this.enemyBarCanvas || !this.enemyBarTexture) {
      return;
    }

    if (!active || maxHp <= 0 || currentHp <= 0) {
      this.enemyBarSprite.visible = false;
      return;
    }

    this.enemyBarSprite.visible = true;
    this.enemyBarSprite.position.set(enemyPos.x, enemyPos.y + 2.15, enemyPos.z);

    const fraction = Math.max(0, Math.min(1, currentHp / maxHp));
    const ctx = this.enemyBarCtx;
    const w = this.enemyBarCanvas.width;
    const h = this.enemyBarCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark pill container
    ctx.fillStyle = 'rgba(24, 16, 16, 0.9)';
    ctx.beginPath();
    ctx.roundRect(8, 6, w - 16, h - 12, 8);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#dc2626';
    ctx.stroke();

    // HP Bar Fill
    const innerX = 14;
    const innerY = 27;
    const innerW = w - 28;
    const innerH = 14;

    ctx.fillStyle = '#2d1414';
    ctx.fillRect(innerX, innerY, innerW, innerH);

    if (fraction > 0) {
      const fillW = Math.max(4, innerW * fraction);
      const fillGrad = ctx.createLinearGradient(innerX, 0, innerX + fillW, 0);
      if (fraction > 0.45) {
        fillGrad.addColorStop(0, '#16a34a');
        fillGrad.addColorStop(1, '#22c55e');
      } else if (fraction > 0.2) {
        fillGrad.addColorStop(0, '#d97706');
        fillGrad.addColorStop(1, '#f59e0b');
      } else {
        fillGrad.addColorStop(0, '#b91c1c');
        fillGrad.addColorStop(1, '#ef4444');
      }
      ctx.fillStyle = fillGrad;
      ctx.fillRect(innerX, innerY, fillW, innerH);
    }

    // Enemy Name & HP text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${enemyName} (${currentHp}/${maxHp})`, w / 2, 9);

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

      // Scale bounce: starts at 0.35, pops to 1.35 at t=0.12, settles to 1.0 at t=0.25
      let scale = splat.baseScale;
      if (splat.elapsed < 0.12) {
        scale = splat.baseScale * (0.35 + (splat.elapsed / 0.12) * 1.0);
      } else if (splat.elapsed < 0.25) {
        const t = (splat.elapsed - 0.12) / 0.13;
        scale = splat.baseScale * (1.35 - t * 0.35);
      }
      splat.sprite.scale.set(scale, scale, 1.0);

      // Upward drift
      splat.sprite.position.y = splat.initialY + splat.elapsed * 0.85;

      // Fade out in last 45% of duration
      if (progress > 0.55) {
        const fade = 1.0 - (progress - 0.55) / 0.45;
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
