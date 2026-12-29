/**
 * Procedural medieval/fantasy background music sequencer.
 * 100% synthesized with Web Audio oscillators — lute (plucked triangle),
 * harp (sine plucks with octave doubling), flute (sine with gentle vibrato),
 * and a tense combat motif (staccato sawtooth).
 * No external audio assets. Safe in headless environments and test runners.
 *
 * The sequencer smoothly crossfades between zone themes based on the player's
 * world zone and combat state:
 *  - Oakhaven Keep: peaceful regal theme
 *  - Wilderness road: adventurous folk melody
 *  - Dawnport: coastal/harbor theme
 *  - Active combat: tense combat motif (overrides all zones)
 *
 * Audio output: this player does NOT own an AudioContext. It routes through the
 * shared AudioEngine (one AudioContext + one master output, also used by the
 * SFX engine) so music and effects cannot get stuck on separate suspended
 * contexts. See src/audio/AudioEngine.ts.
 */

import { getAudioEngine } from './AudioEngine';
import type { GameState } from '../engine/types';
import { isInDawnportRegion } from '../data/dawnportRegion';

export type MusicZone = 'oakhaven' | 'dawnport' | 'wilderness' | 'combat';

type Instrument = 'lute' | 'harp' | 'flute' | 'combat';

interface MelodyNote {
  midi: number;      // MIDI note number
  beats: number;     // offset in beats within the loop
  durBeats: number;  // note length in beats
}

interface ThemeDef {
  bpm: number;
  instrument: Instrument;
  volume: number; // gain into the music bus (0..1)
  notes: MelodyNote[];
  loopBeats: number;
}

function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Zone themes. All in comfortable major/minor folk registers, looping
 * seamlessly so the sequencer can repeat them indefinitely.
 */
export const THEMES: Record<MusicZone, ThemeDef> = {
  oakhaven: {
    // Peaceful regal theme: lively C major flute phrases over the keep courtyard.
    bpm: 120,
    instrument: 'flute',
    volume: 0.10,
    loopBeats: 8,
    notes: [
      { midi: 60, beats: 0, durBeats: 2 },
      { midi: 64, beats: 0, durBeats: 2 },
      { midi: 67, beats: 2, durBeats: 2 },
      { midi: 71, beats: 2, durBeats: 2 },
      { midi: 64, beats: 4, durBeats: 2 },
      { midi: 67, beats: 4, durBeats: 2 },
      { midi: 62, beats: 6, durBeats: 2 },
      { midi: 67, beats: 6, durBeats: 2 }
    ]
  },
  wilderness: {
    // Adventurous folk melody: brisk D mixolydian lute strumming along the King's Road.
    bpm: 120,
    instrument: 'lute',
    volume: 0.09,
    loopBeats: 8,
    notes: [
      { midi: 62, beats: 0, durBeats: 1 },
      { midi: 64, beats: 0.5, durBeats: 1 },
      { midi: 62, beats: 1, durBeats: 1 },
      { midi: 59, beats: 1.5, durBeats: 1 },
      { midi: 57, beats: 2, durBeats: 1 },
      { midi: 59, beats: 2.5, durBeats: 1 },
      { midi: 62, beats: 3, durBeats: 2 },
      { midi: 64, beats: 5, durBeats: 1 },
      { midi: 66, beats: 5.5, durBeats: 1 },
      { midi: 64, beats: 6, durBeats: 1 },
      { midi: 62, beats: 6.5, durBeats: 1 },
      { midi: 60, beats: 7, durBeats: 1 },
      { midi: 62, beats: 7.5, durBeats: 1 },
      { midi: 64, beats: 8, durBeats: 2 }
    ]
  },
  dawnport: {
    // Coastal/harbor theme: sprightly G major harp figures by the eastern sea.
    bpm: 120,
    instrument: 'harp',
    volume: 0.10,
    loopBeats: 9,
    notes: [
      { midi: 67, beats: 0, durBeats: 1.5 },
      { midi: 69, beats: 1.5, durBeats: 1.5 },
      { midi: 67, beats: 3, durBeats: 1.5 },
      { midi: 64, beats: 4.5, durBeats: 1.5 },
      { midi: 62, beats: 6, durBeats: 1 },
      { midi: 64, beats: 7, durBeats: 1 },
      { midi: 62, beats: 8, durBeats: 3 }
    ]
  },
  combat: {
    // Tense combat motif: staccato D minor sawtooth motif during active combat.
    bpm: 120,
    instrument: 'combat',
    volume: 0.14,
    loopBeats: 4,
    notes: [
      { midi: 62, beats: 0, durBeats: 0.35 },
      { midi: 62, beats: 0.4, durBeats: 0.35 },
      { midi: 59, beats: 0.8, durBeats: 0.35 },
      { midi: 59, beats: 1.2, durBeats: 0.35 },
      { midi: 57, beats: 1.6, durBeats: 0.35 },
      { midi: 57, beats: 2, durBeats: 0.35 },
      { midi: 60, beats: 2.4, durBeats: 0.35 },
      { midi: 62, beats: 2.8, durBeats: 0.35 },
      { midi: 64, beats: 3.2, durBeats: 0.35 },
      { midi: 62, beats: 3.6, durBeats: 0.4 }
    ]
  }
};

const CROSSFADE_SECONDS = 1.4;
const LOOKAHEAD_SECONDS = 0.1;
const DEFAULT_MUSIC_VOLUME = 0.5;

// Bright C-major triad used as an audible confirmation when music is switched on.
export const MUSIC_TEST_CHORD_FREQS = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6

/**
 * Deterministic player world zone detection from simulated world position.
 * Combat overrides every zone.
 *
 * World layout (from SceneShell terrain):
 *  - Oakhaven Keep:  x ∈ [-23, 23], z ∈ [-18, 17]
 *  - Dawnport:       x ∈ [44, 160], z ∈ [-64, 76] (2x expanded harbor)
 *  - Elsewhere:      wilderness road / wildlands
 */
export function detectMusicZone(state: GameState): MusicZone {
  if (state.combat) return 'combat';
  const x = state.playerX;
  const z = state.playerZ;
  // Uses the canonical Dawnport region bounds (land footprint + east pier deck)
  // so the area banner and harbor music cover the entire 2x city footprint.
  if (isInDawnportRegion(x, z)) return 'dawnport';
  if (Math.abs(x) <= 23 && z >= -18 && z <= 17) return 'oakhaven';
  return 'wilderness';
}

export class MusicPlayer {
  private ctx: AudioContext | null = null;
  /** This player's bus -> shared master output (shared AudioContext). */
  private masterGain: GainNode | null = null;
  private readonly themeGains = new Map<MusicZone, GainNode>();
  private readonly activeVoices: Array<{ osc: OscillatorNode; gain: GainNode }> = [];

  private enabled = true;
  private volume = DEFAULT_MUSIC_VOLUME;
  private unlocked = false;
  private playing = false;

  private currentZone: MusicZone | null = null;
  /** True when the zone changed before the audio graph existed. */
  private startupThemePending = true;
  /** Set when music is switched on so the confirmation chord plays once audio runs. */
  private pendingTestChord = false;
  private raf: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  private engineUnsub: (() => void) | null = null;
  private autoUnlockHandlers: Array<() => void> = [];

  constructor() {
    this.setupAutoUnlock();

    const engine = getAudioEngine();
    if (engine) {
      // Start as soon as the shared context is running (e.g. unlocked by SFX).
      this.engineUnsub = engine.onUnlocked(() => {
        this.unlocked = true;
        this.maybeStartSequencer();
      });
      if (engine.isUnlocked && engine.context?.state === 'running') {
        this.unlocked = true;
        this.maybeStartSequencer();
      }
    }
  }

  /**
   * Resolve the shared AudioContext and this player's bus on the shared output
   * chain. Creates no context by itself: the context is created/resumed by
   * AudioEngine.unlock() from a user gesture, which also keeps iOS happy.
   * Returns null in headless environments or when Web Audio is unavailable.
   */
  private syncGraph(): { ctx: AudioContext; bus: GainNode } | null {
    const engine = getAudioEngine();
    if (!engine) return null;
    const ctx = engine.context;
    if (!ctx) return null;
    this.ctx = ctx;
    if (!this.masterGain) {
      const master = engine.master;
      if (!master) return null;
      const bus = ctx.createGain();
      bus.gain.value = this.enabled ? this.volume : 0;
      bus.connect(master);
      this.masterGain = bus;
    }
    return { ctx, bus: this.masterGain };
  }

  private setupAutoUnlock(): void {
    if (typeof window === 'undefined') return;

    // Permanent listeners (not once: iOS can suspend/interrupt the shared
    // context later and the next interaction must resume it again).
    const unlock = () => this.unlock();
    this.autoUnlockHandlers.push(unlock);
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
  }

  public unlock(): void {
    const engine = getAudioEngine();
    if (!engine) return;
    void engine.unlock().then(() => {
      if (!this.enabled) return;
      this.unlocked = true;
      this.maybeStartSequencer();
    });
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public currentZoneName(): MusicZone | null {
    return this.currentZone;
  }

  /**
   * Enable/disable background music. Turning on resumes the shared context
   * (when needed), starts the sequencer and immediately plays a short test
   * chord so the user gets audible confirmation of the change.
   */
  public setEnabled(on: boolean): void {
    const wasEnabled = this.enabled;
    this.enabled = on;
    this.applyMasterVolume();

    if (!on) {
      this.stopSequencer();
      return;
    }

    if (!wasEnabled) this.pendingTestChord = true;

    const graph = this.syncGraph();
    if (graph && graph.ctx.state === 'running') {
      this.unlocked = true;
      this.maybeStartSequencer();
      this.flushPendingTestChord();
      return;
    }

    if (!wasEnabled) {
      // Transitioning on: this is a user gesture (the Music toggle), so create
      // and resume the shared context, then start and play the chord.
      void this.startAfterResume();
    }
    // Already enabled but the shared context is still suspended (e.g. the tab
    // was backgrounded): the permanent gesture listeners resume and restart it.
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public setMusicVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterVolume();
  }

  /**
   * Directly select a zone theme (mainly useful for tests/demos).
   */
  public setZone(zone: MusicZone): void {
    this.enterZone(zone);
  }

  /**
   * Re-evaluate the zone from engine state and crossfade themes when it changes.
   * Call on every state sync / tick (HudController does this every frame).
   * Invalid (NaN/Infinity) coordinates are ignored so a bad position cannot
   * kill the soundtrack.
   */
  public updateZone(state: GameState): void {
    if (!Number.isFinite(state.playerX) || !Number.isFinite(state.playerZ)) return;
    const zone = detectMusicZone(state);
    if (zone === this.currentZone) return;
    this.enterZone(zone);
  }

  private enterZone(zone: MusicZone): void {
    if (this.currentZone === zone && !this.startupThemePending) return;

    const previous = this.currentZone;
    this.currentZone = zone;
    this.stepIndex = 0;

    const graph = this.syncGraph();
    if (!graph) {
      // No audio graph yet (e.g. constructed before the first gesture). Keep
      // the zone; the first start fades the new theme in.
      this.startupThemePending = true;
      this.nextNoteTime = 0;
      return;
    }

    const { ctx } = graph;
    const now = ctx.currentTime;
    const fromGain = previous && previous !== zone ? this.getThemeGain(previous) : null;
    const toGain = this.getThemeGain(zone);

    if (this.startupThemePending) {
      // First audible start: bring the theme in (nothing has been playing).
      this.startupThemePending = false;
    } else if (fromGain) {
      fromGain.gain.cancelScheduledValues(now);
      fromGain.gain.setValueAtTime(fromGain.gain.value, now);
      fromGain.gain.linearRampToValueAtTime(0, now + CROSSFADE_SECONDS);
    }

    toGain.gain.cancelScheduledValues(now);
    toGain.gain.setValueAtTime(0, now);
    toGain.gain.linearRampToValueAtTime(THEMES[zone].volume, now + CROSSFADE_SECONDS);

    this.nextNoteTime = now;
    this.maybeStartSequencer();
  }

  private getThemeGain(zone: MusicZone): GainNode {
    const ctx = this.ctx;
    if (!ctx) throw new Error('AudioContext unavailable');
    let gain = this.themeGains.get(zone);
    if (!gain) {
      gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.connect(this.masterGain!);
      this.themeGains.set(zone, gain);
    }
    return gain;
  }

  private applyMutedVolume(): number {
    return this.enabled ? this.volume : 0;
  }

  private applyMasterVolume(): void {
    if (!this.masterGain || !this.ctx) return;
    try {
      this.masterGain.gain.setValueAtTime(this.applyMutedVolume(), this.ctx.currentTime);
    } catch {
      // Safe no-op
    }
  }

  private async startAfterResume(): Promise<void> {
    const engine = getAudioEngine();
    if (!engine) return;
    await engine.unlock();
    if (!this.enabled) return;
    this.unlocked = true;
    const graph = this.syncGraph();
    if (!graph || graph.ctx.state !== 'running') return;
    this.maybeStartSequencer();
    this.flushPendingTestChord();
  }

  private maybeStartSequencer(): void {
    if (this.playing) return;
    const graph = this.syncGraph();
    if (!graph || graph.ctx.state !== 'running') return;
    if (!this.enabled || !this.currentZone) return;

    this.playing = true;
    this.stepIndex = 0;
    this.nextNoteTime = graph.ctx.currentTime;

    if (this.startupThemePending && this.currentZone) {
      const now = graph.ctx.currentTime;
      const gain = this.getThemeGain(this.currentZone);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(THEMES[this.currentZone].volume, now + CROSSFADE_SECONDS);
      this.startupThemePending = false;
    }

    this.tick();
    this.flushPendingTestChord();
  }

  private flushPendingTestChord(): void {
    if (!this.pendingTestChord || !this.playing || !this.enabled) return;
    this.pendingTestChord = false;
    this.playTestChord();
  }

  private stopSequencer(): void {
    this.playing = false;
    if (this.raf !== null) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }

  private scheduleTick(): void {
    if (typeof requestAnimationFrame === 'function') {
      this.raf = requestAnimationFrame(() => this.tick());
    } else {
      this.raf = null;
    }
  }

  private tick(): void {
    if (!this.playing) {
      this.raf = null;
      return;
    }

    const graph = this.syncGraph();
    if (!graph || graph.ctx.state !== 'running') {
      // Suspended/interrupted (iOS backgrounding, audio interruption): keep the
      // loop alive and resume via unlock()/gesture listeners. Never schedule
      // notes into a non-running context.
      this.scheduleTick();
      return;
    }

    try {
      const ctx = graph.ctx;
      const now = ctx.currentTime;

      // If the tab was backgrounded or the context was suspended, nextNoteTime
      // can fall far behind. Resync instead of bursting stale notes into the
      // past (which would play truncated and be torn down as silent).
      if (this.nextNoteTime < now - 0.25) {
        this.stepIndex = 0;
        this.nextNoteTime = now;
      }

      const theme = THEMES[this.currentZone ?? 'oakhaven'];
      const spb = 60 / theme.bpm;

      let scheduled = 0;
      while (this.nextNoteTime < now + LOOKAHEAD_SECONDS) {
        const note = theme.notes[this.stepIndex];
        if (note) this.triggerNote(note, this.nextNoteTime, theme);
        this.stepIndex = (this.stepIndex + 1) % theme.notes.length;
        this.nextNoteTime += spb * note.beats;
        // Hard guard against a runaway catch-up loop.
        if (++scheduled > 512) {
          this.nextNoteTime = now + LOOKAHEAD_SECONDS;
          break;
        }
      }
    } catch {
      // Safe no-op: a bad note should never kill the sequencer.
    }

    this.scheduleTick();
  }

  private triggerNote(note: MelodyNote, startTime: number, theme: ThemeDef): void {
    const graph = this.syncGraph();
    if (!graph || !this.masterGain) return;
    if (!Number.isFinite(note?.midi) || !Number.isFinite(startTime) || note.durBeats <= 0) return;
    // Never schedule audio into the past: a stale note would be truncated and,
    // before the resync guard, torn down immediately as silent.
    if (startTime < graph.ctx.currentTime - 0.05) return;

    const gainNode = this.getThemeGain(this.currentZone ?? 'oakhaven');
    const dur = (60 / theme.bpm) * note.durBeats;

    try {
      switch (theme.instrument) {
        case 'flute': {
          this.playFlute(graph.ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'lute': {
          this.playLute(graph.ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'harp': {
          this.playHarp(graph.ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'combat': {
          this.playCombatStab(graph.ctx, gainNode, note.midi, startTime, dur * 0.55);
          break;
        }
      }
    } catch {
      // Safe no-op
    }
  }

  /**
   * Play a short, bright major triad through the music bus. Called the moment
   * music is switched on so the user gets instant confirmation that audio is
   * actually flowing (and that the shared context resumed on iOS).
   */
  public playTestChord(): void {
    if (!this.enabled) return;
    const graph = this.syncGraph();
    if (!graph || graph.ctx.state !== 'running' || !this.masterGain) return;

    const { ctx } = graph;
    const now = ctx.currentTime + 0.04;
    const bus = this.masterGain;

    MUSIC_TEST_CHORD_FREQS.forEach((freq, index) => {
      const start = now + index * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  private playFlute(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(mtof(midi), startTime);

    // Gentle breath vibrato (5 Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.0, startTime);
    lfoGain.gain.setValueAtTime(2.2, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.35, startTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(gain);
    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.05);
    lfo.start(startTime);
    lfo.stop(startTime + dur + 0.1);

    this.trackVoice(osc, gain, startTime + dur + 0.1);
    this.trackVoice(lfo, lfoGain, startTime + dur + 0.1);
  }

  private playLute(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number
  ): void {
    // Layered triangle + sawtooth harmonics with fast low-pass pluck envelope.
    const freq = mtof(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, startTime);
    filter.frequency.exponentialRampToValueAtTime(400, startTime + 0.25);
    filter.Q.value = 1.2;
    filter.connect(out);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0, startTime);
    envGain.gain.linearRampToValueAtTime(0.35, startTime + 0.008);
    envGain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.4, dur));
    envGain.connect(filter);

    const oscs: OscillatorNode[] = [];
    const types: OscillatorType[] = ['triangle', 'sawtooth'];
    const gains = [0.6, 0.25];
    types.forEach((t, i) => {
      const osc = ctx.createOscillator();
      osc.type = t;
      osc.frequency.setValueAtTime(freq * (i === 0 ? 1 : 2), startTime);
      const g = ctx.createGain();
      g.gain.value = gains[i];
      osc.connect(g);
      g.connect(envGain);
      osc.start(startTime);
      osc.stop(startTime + Math.min(0.4, dur) + 0.05);
      oscs.push(osc);
      this.trackVoice(osc, g, startTime + Math.min(0.4, dur) + 0.1);
    });
    this.trackVoice(oscs[0], envGain, startTime + Math.min(0.4, dur) + 0.1);
  }

  private playHarp(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3000, startTime);
    filter.frequency.exponentialRampToValueAtTime(600, startTime + 0.3);
    filter.Q.value = 0.8;
    filter.connect(out);

    [midi, midi + 12].forEach((harmonic, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(mtof(harmonic), startTime);
      const peak = i === 0 ? 0.35 : 0.15;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.35, dur));
      osc.connect(gain);
      gain.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + Math.min(0.35, dur) + 0.05);
      this.trackVoice(osc, gain, startTime + Math.min(0.35, dur) + 0.1);
    });
  }

  private playCombatStab(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number
  ): void {
    [midi, midi - 12].forEach((harmonic, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(mtof(harmonic), startTime);

      const peak = i === 0 ? 0.5 : 0.3;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.05);
      this.trackVoice(osc, gain, startTime + dur + 0.1);
    });
  }

  private trackVoice(osc: OscillatorNode, gain: GainNode, releaseAt: number): void {
    const entry = { osc, gain };
    this.activeVoices.push(entry);
    // Self-clean after the voice is clearly silent. Clamp at zero: a voice that
    // somehow ends up in the past must not be stopped before it can be heard.
    if (typeof setTimeout === 'function') {
      const now = this.ctx?.currentTime ?? 0;
      const delayMs = Math.max(0, (releaseAt - now) * 1000) + 250;
      setTimeout(() => {
        const idx = this.activeVoices.indexOf(entry);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
        try {
          osc.disconnect();
          gain.disconnect();
          osc.stop();
        } catch {
          // Safe no-op
        }
      }, delayMs);
    }
  }

  public dispose(): void {
    this.engineUnsub?.();
    this.engineUnsub = null;
    for (const handler of this.autoUnlockHandlers) {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('touchstart', handler);
      window.removeEventListener('keydown', handler);
      window.removeEventListener('click', handler);
    }
    this.autoUnlockHandlers = [];

    this.stopSequencer();
    for (const voice of this.activeVoices) {
      try {
        voice.osc.stop();
        voice.osc.disconnect();
        voice.gain.disconnect();
      } catch {
        // Safe no-op
      }
    }
    this.activeVoices.length = 0;
    for (const gain of this.themeGains.values()) {
      try {
        gain.disconnect();
      } catch {
        // Safe no-op
      }
    }
    this.themeGains.clear();

    // The AudioContext and master output belong to the shared AudioEngine and
    // may still be used by SFX (or another player) — never close them here.
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Safe no-op
      }
      this.masterGain = null;
    }
    this.ctx = null;
    this.unlocked = false;
  }

  /** Exposed for diagnostics/tests: shared context and this player's bus. */
  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  get outputBus(): GainNode | null {
    return this.masterGain;
  }
}