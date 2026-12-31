/**
 * Procedural Web Audio API Sound Synthesizer for Eldoria: Keep of Oakhaven.
 * 100% procedural (zero external audio asset dependencies).
 * Safe in headless environments, test runners, and browsers with suspended AudioContext.
 *
 * Audio output is shared with MusicPlayer through AudioEngine: one AudioContext
 * and one master output node, with a per-instance bus for volume/mute.
 */

import { MAX_LEVEL } from '../engine/xp';
import { getAudioEngine } from './AudioEngine';

export class SoundEffects {
  private ctx: AudioContext | null = null;
  /** This instance's bus -> shared master output (shared AudioContext). */
  private masterGain: GainNode | null = null;
  private isMuted = false;
  private volume = 0.5;

  constructor() {
    this.setupAutoUnlock();
  }

  /**
   * Resolve the shared AudioContext and this instance's bus on the shared
   * output chain (AudioContext -> shared master -> destination). Returns null
   * when running headless or Web Audio is unavailable. The context is
   * created/resumed via AudioEngine so SFX and music share one context and one
   * master output.
   */
  private syncGraph(ensureContext = false): { ctx: AudioContext; masterGain: GainNode } | null {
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

  /**
   * Safe getter for AudioContext. Returns null if running headless or unsupported.
   */
  private getContext(): AudioContext | null {
    return this.syncGraph(true)?.ctx ?? null;
  }

  /**
   * Automatically attaches one-time user gesture listeners to safely unlock AudioContext.
   */
  private setupAutoUnlock(): void {
    if (typeof window === 'undefined') return;

    const unlock = () => {
      this.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('touchstart', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    window.addEventListener('click', unlock, { passive: true, once: true });
  }

  /**
   * Unlock the shared AudioContext safely upon user interaction. SFX and music
   * share the same context/output chain, so unlocking here also resumes music.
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

  // ==========================================
  // Combat Sound Synthesis
  // ==========================================

  /**
   * Swoosh / whoosh of a blade swing.
   */
  public playCombatSwing(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(500, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.15);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Punchy thud & impact when damage is dealt.
   */
  public playCombatHit(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // Punch low tone
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.12);

      oscGain.gain.setValueAtTime(0.4, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);

      // Noise impact burst
      const noise = this.createNoiseBuffer(0.1);
      if (noise) {
        const source = ctx.createBufferSource();
        source.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(200, now + 0.09);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.35, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

        source.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this.masterGain);
        source.start(now);
        source.stop(now + 0.1);
      }
    } catch {
      // Safe no-op
    }
  }

  /**
   * Metallic deflection or soft air whistle when attack misses.
   */
  public playCombatMiss(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(960, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.14);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Bow string twang and arrow release.
   */
  public playBowShoot(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Ethereal magical surge and resonant harmonics.
   */
  public playSpellCast(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const freqs = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6

      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startTime = now + idx * 0.04;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.08, startTime + 0.22);

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.18, startTime + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.26);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(startTime);
        osc.stop(startTime + 0.28);
      });
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // Gathering Skill Synthesis
  // ==========================================

  /**
   * Axe impact into wood trunk (sharp click + resonant woodblock thud).
   */
  public playWoodcutChop(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // Wood block tone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);

      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);

      // Wood chip crack
      const noise = this.createNoiseBuffer(0.05);
      if (noise) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1200, now);
        filter.Q.setValueAtTime(3, now);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.25, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.05);
      }
    } catch {
      // Safe no-op
    }
  }

  /**
   * Pickaxe strike on mineral ore (sharp high metallic ping).
   */
  public playMinePickaxeClink(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const freqs = [1840, 2450];

      freqs.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.18);

        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + 0.22);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Water ripple, bubble pop, and splash from fishing.
   */
  public playFishSplash(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // Bubble pop (pitch rises rapidly)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(450, now + 0.07);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);

      // Splash spray noise
      const noise = this.createNoiseBuffer(0.12);
      if (noise) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(800, now);
        filter.frequency.linearRampToValueAtTime(400, now + 0.12);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.28, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.13);
      }
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // Artisan Skill Synthesis
  // ==========================================

  /**
   * Cooking skillet crackle & sizzle.
   */
  public playCookingSizzle(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const noise = this.createNoiseBuffer(0.24);
      if (!noise) return;

      const src = ctx.createBufferSource();
      src.buffer = noise;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2600, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.25);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Heavy blacksmith anvil hammer clink with resonant decay.
   */
  public playSmithAnvilClink(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const freqs = [880, 2240, 3680];

      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const decay = 0.18 + i * 0.08;
        gain.gain.setValueAtTime(0.3 / (i + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + decay);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + decay + 0.02);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Crafting ratchet / leather assembly tick.
   */
  public playCraftTick(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      [0, 0.035].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + offset;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 1100 : 1500, start);

        gain.gain.setValueAtTime(0.22, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.025);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.03);
      });
    } catch {
      // Safe no-op
    }
  }

  // ==========================================
  // Jingle & UI Synthesis
  // ==========================================

  /**
   * Triumphant level up fanfare arpeggio (C4 - E4 - G4 - C5).
   * Milestone levels (10, 20, …, 90 and 99) sound a grander, bell-laden chime.
   */
  public playLevelUpFanfare(newLevel?: number): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const isMilestone =
        newLevel !== undefined && (newLevel % 10 === 0 || newLevel === MAX_LEVEL);
      if (isMilestone) {
        this.playMilestoneFanfare(now);
      } else {
        this.playLevelUpArpeggio(now);
      }
    } catch {
      // Safe no-op
    }
  }

  /**
   * Standard level up arpeggio: C4 - E4 - G4 - C5.
   */
  private playLevelUpArpeggio(now: number): void {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;
    try {
      const notes = [
        { freq: 261.63, time: 0, dur: 0.1 },
        { freq: 329.63, time: 0.09, dur: 0.1 },
        { freq: 392.0, time: 0.18, dur: 0.1 },
        { freq: 523.25, time: 0.28, dur: 0.42 }
      ];

      notes.forEach((note) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + note.time;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.3, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + note.dur + 0.02);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Grand milestone chime: two-octave arpeggio plus sustained bell-like high
   * C/E/G chimes and a low royal swell. Used for levels 10/20/…/90 and 99.
   */
  private playMilestoneFanfare(now: number): void {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;
    try {
      // Two-octave arpeggio: C4 E4 G4 C5 E5 G5 C6
      const arp = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
      arp.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + i * 0.09;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.3, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.55);
      });

      // Bell-like chimes on high C / E / G with long decay
      [523.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + 0.28 + i * 0.07;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.22, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 1.0);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 1.1);
      });

      // Low royal swell on C2
      const swell = ctx.createOscillator();
      const swellGain = ctx.createGain();
      swell.type = 'sine';
      swell.frequency.setValueAtTime(130.81, now);
      swellGain.gain.setValueAtTime(0.001, now);
      swellGain.gain.linearRampToValueAtTime(0.18, now + 0.3);
      swellGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      swell.connect(swellGain);
      swellGain.connect(this.masterGain!);
      swell.start(now);
      swell.stop(now + 2.3);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Bright double coin pickup chime (B5 -> E6).
   */
  public playCoinPickupChime(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const tones = [
        { freq: 987.77, start: now, dur: 0.08 },
        { freq: 1318.51, start: now + 0.07, dur: 0.22 }
      ];

      tones.forEach((t) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(t.freq, t.start);

        gain.gain.setValueAtTime(0.24, t.start);
        gain.gain.exponentialRampToValueAtTime(0.001, t.start + t.dur);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(t.start);
        osc.stop(t.start + t.dur + 0.02);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Majestic quest complete fanfare flourish — grander than a level-up fanfare,
   * with a low harmony layer beneath the arpeggio and a sustained tonic finish.
   */
  public playQuestFanfare(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 392.0, time: 0, dur: 0.12 },
        { freq: 523.25, time: 0.11, dur: 0.12 },
        { freq: 587.33, time: 0.22, dur: 0.12 },
        { freq: 659.25, time: 0.33, dur: 0.14 },
        { freq: 783.99, time: 0.44, dur: 0.14 },
        { freq: 1046.5, time: 0.6, dur: 0.8 }
      ];

      notes.forEach((note) => {
        // Lead arpeggio
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + note.time;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.32, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + note.dur + 0.02);

        // Low harmony layer (one octave below) for grandeur
        const bass = ctx.createOscillator();
        const bassGain = ctx.createGain();
        const bassStart = now + note.time;
        bass.type = 'sine';
        bass.frequency.setValueAtTime(note.freq / 2, bassStart);
        bassGain.gain.setValueAtTime(0.001, bassStart);
        bassGain.gain.linearRampToValueAtTime(0.14, bassStart + 0.03);
        bassGain.gain.exponentialRampToValueAtTime(0.001, bassStart + note.dur + 0.2);
        bass.connect(bassGain);
        bassGain.connect(this.masterGain!);
        bass.start(bassStart);
        bass.stop(bassStart + note.dur + 0.25);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Subtle crisp tactile UI button click.
   */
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

  /**
   * Exposed for diagnostics/tests: shared context and this instance's bus.
   * Both are wired into the shared AudioEngine output chain.
   */
  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  get outputBus(): GainNode | null {
    return this.masterGain;
  }
}

export const soundEffects = new SoundEffects();
