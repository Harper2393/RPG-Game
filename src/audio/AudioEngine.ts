/**
 * Shared Web Audio foundation for Eldoria: Keep of Oakhaven.
 *
 * Every sound effect and the music sequencer must route through this single
 * AudioContext and this single master output node:
 *
 *   AudioContext -> masterGain (1.0) -> destination
 *                     ├── SFX bus    (SFX volume/mute)
 *                     └── music bus  (music volume/mute)
 *
 * Why share it: Safari/iOS only starts an AudioContext from a user gesture and
 * can leave a separately created context suspended (or "interrupted" after an
 * audio interruption/backgrounding). If music and SFX each own a context, the
 * music context can stay suspended forever while SFX (created lazily inside the
 * first gesture) plays normally — the "music silent, clicks fine" bug.
 *
 * The players own their bus gain so volume/mute stays independent; the context
 * and master output are shared.
 */

export type AudioUnlockedListener = () => void;

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private unlocked = false;
  private listenersAttached = false;
  private unlockListeners = new Set<AudioUnlockedListener>();

  static getInstance(): AudioEngine | null {
    if (typeof window === 'undefined') return null;
    if (!AudioEngine.instance) AudioEngine.instance = new AudioEngine();
    return AudioEngine.instance;
  }

  /** Test seam: drop the shared graph so the next getInstance() rebuilds it. */
  static resetForTests(): void {
    const previous = AudioEngine.instance;
    AudioEngine.instance = null;
    const ctx = previous?.ctx;
    if (ctx && typeof ctx.close === 'function') {
      void ctx.close().catch(() => {
        // Safe no-op
      });
    }
  }

  private constructor() {
    this.attachGestureListeners();
  }

  /** The shared AudioContext, or null when unavailable/not created yet. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  /** The shared master output node (context -> master -> destination). */
  get master(): GainNode | null {
    return this.masterGain;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  /**
   * Subscribe to "shared context is running". Used by the music sequencer so
   * it starts as soon as SFX (or any other audio) unlocks the shared context.
   */
  onUnlocked(listener: AudioUnlockedListener): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  /**
   * Create the shared graph if needed and resume it. Must be called from a
   * user gesture to satisfy autoplay policies; safe to call repeatedly
   * (e.g. on every toggle) and a no-op once running.
   */
  public async unlock(): Promise<void> {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === 'running') {
      this.setUnlocked(true);
      return;
    }
    if (ctx.state === 'closed') return;

    try {
      await ctx.resume();
    } catch {
      // Autoplay policy blocked it (or no gesture). The permanent gesture
      // listeners below retry on the next interaction.
      return;
    }
    // `state` can include 'interrupted' in some WebAudio implementations; the
    // cast keeps the narrowing valid across TypeScript/lib.dom versions.
    if ((ctx.state as string) === 'running') this.setUnlocked(true);
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 1;

      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;

      // If something else resumes the shared context (interruption cleared,
      // app foregrounded), tell the players so they can restart/resize.
      ctx.addEventListener('statechange', () => {
        if (ctx.state === 'running') this.setUnlocked(true);
      });

      return ctx;
    } catch {
      this.ctx = null;
      this.masterGain = null;
      return null;
    }
  }

  private setUnlocked(value: boolean): void {
    if (this.unlocked === value) return;
    this.unlocked = value;
    if (value) {
      for (const listener of this.unlockListeners) {
        try {
          listener();
        } catch {
          // A listener must never break audio unlock.
        }
      }
    }
  }

  /**
   * One-time-per-engine user-gesture listeners. They stay attached (rather
   * than `once`) because iOS can suspend/interrupt the shared context later
   * and the next interaction must resume it again.
   */
  private attachGestureListeners(): void {
    if (typeof window === 'undefined' || this.listenersAttached) return;
    this.listenersAttached = true;

    const unlock = () => {
      void this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
  }
}

export function getAudioEngine(): AudioEngine | null {
  return AudioEngine.getInstance();
}