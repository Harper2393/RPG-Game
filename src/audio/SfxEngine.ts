/**
 * Standalone procedural Web Audio API sound effects engine for Eldoria.
 * 100% synthesized — zero external audio asset dependencies.
 *
 * This module is independent of SoundEffects and MusicPlayer: it owns its own
 * class, its own bus gain, and its own sound palette. It still routes through
 * the shared AudioEngine (one AudioContext + one master output) so SFX and
 * music cannot get stuck on separate suspended contexts on iOS/Safari — see
 * src/audio/AudioEngine.ts.
 *
 * Every sound method is wrapped in try/catch and no-ops when Web Audio is
 * unavailable or the context is suspended, so it is safe to call from gameplay
 * loops, headless environments, and test runners.
 *
 * Mute/enabled state is exposed through setMuted/toggleMute/isMutedState so it
 * can be synced with the HUD SFX On/Off setting (the HUD toggle drives these
 * methods).
 */

import { getAudioEngine } from './AudioEngine';

type SfxBus = { ctx: AudioContext; masterGain: GainNode };

export class SfxEngine {
  private ctx: AudioContext | null = null;
  /** This instance's bus -> shared master output (shared AudioContext). */
  private masterGain: GainNode | null = null;
  private isMuted = false;
  private volume = 0.5;
  private listenersAttached = false;
  private readonly unlockHandler = () => {
    this.unlock();
  };

  constructor() {
    this.setupAutoUnlock();
  }

  /**
   * Attaches one-time-per-engine user gesture listeners to safely unlock the
   * shared AudioContext on mobile (pointer/touch/key/click). Permanent rather
   * than `once`: iOS can suspend/interrupt the shared context and the next
   * interaction must resume it again.
   */
  private setupAutoUnlock(): void {
    if (typeof window === 'undefined' || this.listenersAttached) return;
    this.listenersAttached = true;

    window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
    window.addEventListener('touchstart', this.unlockHandler, { passive: true });
    window.addEventListener('keydown', this.unlockHandler, { passive: true });
    window.addEventListener('click', this.unlockHandler, { passive: true });
  }

  /**
   * Resolve the shared AudioContext and this instance's bus on the shared
   * output chain (AudioContext -> shared master -> destination). Returns null
   * when running headless or Web Audio is unavailable. When ensureContext is
   * true the shared context is created/resumed via AudioEngine (must be driven
   * by a user gesture on mobile).
   */
  private syncGraph(ensureContext = false): SfxBus | null {
    const engine = getAudioEngine();
    if (!engine) return null;

    if (!engine.context) {
      // Playing audio should make sure the shared context exists; volume/mute
      // changes must not create one (they may run before any user gesture).
      if (!ensureContext) return null;
      void engine.unlock();
    }
    const ctx = engine.context;
    const master = engine.master;
    if (!ctx || !master) return null;

    this.ctx = ctx;
    if (!this.masterGain) {
      const bus = ctx.createGain();
      bus.gain.value = this.isMuted ? 0 : this.volume;
      bus.connect(master);
      this.masterGain = bus;
    }
    return { ctx, masterGain: this.masterGain };
  }

  /** Safe getter for the shared AudioContext. Null when unsupported/headless. */
  private getContext(): AudioContext | null {
    return this.syncGraph(true)?.ctx ?? null;
  }

  /**
   * Unlock/resume the shared AudioContext. Safe to call repeatedly; on mobile
   * this must be triggered by a user gesture (see setupAutoUnlock).
   */
  public unlock(): void {
    const engine = getAudioEngine();
    if (!engine) return;
    void engine.unlock().then(() => {
      // Create the SFX bus on the shared chain even when idle, so SFX and
      // music are guaranteed to share the same context/master output.
      this.syncGraph(false);
    });
  }

  public isUnlocked(): boolean {
    return getAudioEngine()?.isUnlocked ?? false;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    const graph = this.syncGraph(false);
    if (graph) {
      try {
        graph.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, graph.ctx.currentTime);
      } catch {
        // Safe no-op
      }
    }
  }

  public isMutedState(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public setMasterVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    const graph = this.syncGraph(false);
    if (graph && !this.isMuted) {
      try {
        graph.masterGain.gain.setValueAtTime(this.volume, graph.ctx.currentTime);
      } catch {
        // Safe no-op
      }
    }
  }

  /**
   * Detach the gesture listeners. Mostly for test/teardown hygiene; the
   * shared AudioContext and master output belong to AudioEngine and are not
   * closed here.
   */
  public dispose(): void {
    if (typeof window === 'undefined' || !this.listenersAttached) return;
    this.listenersAttached = false;
    window.removeEventListener('pointerdown', this.unlockHandler);
    window.removeEventListener('touchstart', this.unlockHandler);
    window.removeEventListener('keydown', this.unlockHandler);
    window.removeEventListener('click', this.unlockHandler);
    this.masterGain = null;
    this.ctx = null;
  }

  private createNoiseBuffer(durationSeconds = 0.5): AudioBuffer | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    try {
      const bufferSize = Math.floor(ctx.sampleRate * durationSeconds);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    } catch {
      return null;
    }
  }

  /**
   * Play a single tonal note through the shared SFX bus with an attack/release
   * envelope. Used as the building block for most SFX.
   */
  private note(
    ctx: AudioContext,
    out: GainNode,
    opts: {
      type?: OscillatorType;
      freq: number;
      start?: number;
      dur?: number;
      gain?: number;
      attack?: number;
      detune?: number;
    },
  ): void {
    const {
      type = 'sine',
      freq,
      start = ctx.currentTime,
      dur = 0.1,
      gain = 0.2,
      attack = 0.01,
      detune = 0,
    } = opts;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (detune) osc.detune.setValueAtTime(detune, start);

    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(g);
    g.connect(out);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    out: GainNode,
    opts: {
      start?: number;
      dur?: number;
      gain?: number;
      filterType?: BiquadFilterType;
      freq?: number;
    },
  ): void {
    const {
      start = ctx.currentTime,
      dur = 0.1,
      gain = 0.25,
      filterType = 'lowpass',
      freq = 1000,
    } = opts;
    const noise = this.createNoiseBuffer(dur);
    if (!noise) return;

    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, start);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(start);
    src.stop(start + dur);
  }

  // ==========================================
  // Combat Sound Synthesis
  // ==========================================

  /** Sword slash whoosh: two detuned sawtooths through a sweeping low-pass. */
  public playMeleeSlash(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.13);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(420, now);
      osc1.frequency.exponentialRampToValueAtTime(130, now + 0.12);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(600, now);
      osc2.frequency.exponentialRampToValueAtTime(180, now + 0.12);
      osc2.detune.setValueAtTime(14, now);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(now);
      osc1.stop(now + 0.15);
      osc2.start(now);
      osc2.stop(now + 0.15);
    } catch {
      // Safe no-op
    }
  }

  /** Punchy melee hit / impact thud. */
  public playMeleeHit(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.14);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);

      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.11,
        gain: 0.34,
        filterType: 'lowpass',
        freq: 900,
      });
    } catch {
      // Safe no-op
    }
  }

  /** Bowstring release twang: sawtooth with a rapid pitch fall. */
  public playBowRelease(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.1);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch {
      // Safe no-op
    }
  }

  /** Arrow impact thud: low falling tone plus a soft noise thud. */
  public playArrowThud(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(75, now);
      osc.frequency.linearRampToValueAtTime(48, now + 0.12);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);

      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.1,
        gain: 0.28,
        filterType: 'lowpass',
        freq: 420,
      });
    } catch {
      // Safe no-op
    }
  }

  /** Magic spell charge: an ascending, swelling arpeggio building tension. */
  public playMagicCharge(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [200, 300, 400, 466, 523.25].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.06,
          dur: 0.34,
          gain: 0.13,
          attack: 0.03,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Elemental burst: a bright major chord that decays quickly. */
  public playElementalBurst(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'triangle',
          freq,
          start: now + i * 0.03,
          dur: 0.36,
          gain: 0.22,
          attack: 0.01,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Enemy defeat: descending minor arpeggio with a low thud. */
  public playEnemyDefeat(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [440, 349.23, 293.66, 220].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.09,
          dur: 0.26,
          gain: 0.18,
          attack: 0.02,
        });
      });

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(62, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // Skilling Sound Synthesis
  // ==========================================

  /** Pickaxe strike on ore: two high metallic sine pings. */
  public playPickaxeClink(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [1760, 2640].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.03,
          dur: 0.18,
          gain: 0.26,
          attack: 0.005,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Woodcutting axe chop into a trunk: wood tone plus chip crack. */
  public playAxeChop(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(270, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.44, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);

      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.06,
        gain: 0.26,
        filterType: 'bandpass',
        freq: 1300,
      });
    } catch {
      // Safe no-op
    }
  }

  /** Fishing splash: rising bubble pop plus water spray noise. */
  public playFishingSplash(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.07);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);

      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.13,
        gain: 0.28,
        filterType: 'bandpass',
        freq: 850,
      });
    } catch {
      // Safe no-op
    }
  }

  /** Anvil hammer clang: resonant multi-partial metallic decay. */
  public playAnvilClang(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [440, 1100, 1760].forEach((freq, i) => {
        const decay = 0.22 + i * 0.06;
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.01,
          dur: decay,
          gain: 0.3 / (i + 1),
          attack: 0.005,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Cooking sizzle: high-pass filtered crackle noise. */
  public playCookingSizzle(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.26,
        gain: 0.18,
        filterType: 'highpass',
        freq: 3200,
      });
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // UI & Progression Sound Synthesis
  // ==========================================

  /** Coin jingle: a bright ascending chime. */
  public playCoinJingle(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [880, 1175, 1568].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.05,
          dur: 0.2,
          gain: 0.22,
          attack: 0.005,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Equip armor clink: two close high metallic pings. */
  public playEquipClink(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [1245, 1397].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.02,
          dur: 0.12,
          gain: 0.24,
          attack: 0.003,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Subtle crisp tactile UI button click. */
  public playUiClick(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(820, now);
      osc.frequency.exponentialRampToValueAtTime(350, now + 0.025);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Safe no-op
    }
  }

  /** Eat/drink gulp: a low, quickly falling tone. */
  public playEatGulp(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.14);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.3, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);

      this.noiseBurst(ctx, this.masterGain!, {
        start: now,
        dur: 0.12,
        gain: 0.16,
        filterType: 'lowpass',
        freq: 300,
      });
    } catch {
      // Safe no-op
    }
  }

  /** Drink gulp: slightly higher and shorter than the eat gulp. */
  public playDrinkGulp(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.12);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.3, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Safe no-op
    }
  }

  /** Prayer altar chime: a soft, sustained bell-like chord with long decay. */
  public playPrayerChime(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq,
          start: now + i * 0.05,
          dur: 1.0,
          gain: 0.16,
          attack: 0.05,
        });
      });
    } catch {
      // Safe no-op
    }
  }

  /** Quest progress fanfare: an ascending flourish with a sustained finish. */
  public playQuestProgressFanfare(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [392, 523.25, 659.25, 783.99].forEach((freq, i) => {
        this.note(ctx, this.masterGain!, {
          type: 'triangle',
          freq,
          start: now + i * 0.08,
          dur: 0.16,
          gain: 0.3,
          attack: 0.02,
        });
      });
      this.note(ctx, this.masterGain, {
        type: 'sine',
        freq: 523.25,
        start: now + 0.32,
        dur: 0.7,
        gain: 0.2,
        attack: 0.03,
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Celebratory multi-note level-up jingle (C4-E4-G4-C5 arpeggio). Milestone
   * levels (10, 20, …, 90 and 99) sound a grander two-octave arpeggio plus
   * sustained high bell chimes.
   */
  public playLevelUpJingle(newLevel?: number): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const isMilestone =
        newLevel !== undefined && (newLevel % 10 === 0 || newLevel === 99);

      if (isMilestone) {
        [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          this.note(ctx, this.masterGain!, {
            type: 'triangle',
            freq,
            start: now + i * 0.08,
            dur: 0.46,
            gain: 0.3,
            attack: 0.02,
          });
        });
        [523.25, 783.99, 1046.5].forEach((freq, i) => {
          this.note(ctx, this.masterGain!, {
            type: 'sine',
            freq,
            start: now + 0.3 + i * 0.07,
            dur: 1.1,
            gain: 0.18,
            attack: 0.05,
          });
        });
      } else {
        [261.63, 329.63, 392, 523.25].forEach((freq, i) => {
          this.note(ctx, this.masterGain!, {
            type: 'triangle',
            freq,
            start: now + i * 0.09,
            dur: 0.12,
            gain: 0.28,
            attack: 0.02,
          });
        });
        this.note(ctx, this.masterGain!, {
          type: 'sine',
          freq: 523.25,
          start: now + 0.28,
          dur: 0.5,
          gain: 0.25,
          attack: 0.03,
        });
      }
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // Diagnostics / test seams
  // ==========================================

  /** The shared AudioContext, or null when unavailable/not created yet. */
  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  /** This instance's bus gain node on the shared output chain. */
  get outputBus(): GainNode | null {
    return this.masterGain;
  }
}

export const sfxEngine = new SfxEngine();
