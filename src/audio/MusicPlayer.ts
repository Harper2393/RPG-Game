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
 */

import { GameState } from '../engine/types';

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
  volume: number; // gain into the master bus (0..1)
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
const THEMES: Record<MusicZone, ThemeDef> = {
  oakhaven: {
    // Peaceful regal theme: slow C major flute phrases over the keep courtyard.
    bpm: 64,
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
    // Adventurous folk melody: D mixolydian lute strumming along the King's Road.
    bpm: 100,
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
    // Coastal/harbor theme: lilting G major harp figures by the eastern sea.
    bpm: 72,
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
    bpm: 140,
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

/**
 * Deterministic player world zone detection from simulated world position.
 * Combat overrides every zone.
 *
 * World layout (from SceneShell terrain):
 *  - Oakhaven Keep:  x ∈ [-23, 23], z ∈ [-18, 17]
 *  - Dawnport:       x ≥ 80 (Far East harbor)
 *  - Elsewhere:      wilderness road / wildlands
 */
export function detectMusicZone(state: GameState): MusicZone {
  if (state.combat) return 'combat';
  const x = state.playerX;
  const z = state.playerZ;
  if (x >= 80) return 'dawnport';
  if (Math.abs(x) <= 23 && z >= -18 && z <= 17) return 'oakhaven';
  return 'wilderness';
}

export class MusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly themeGains = new Map<MusicZone, GainNode>();
  private readonly activeVoices: Array<{ osc: OscillatorNode; gain: GainNode }> = [];

  private enabled = true;
  private volume = DEFAULT_MUSIC_VOLUME;
  private unlocked = false;
  private playing = false;

  private currentZone: MusicZone | null = null;
  private raf: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  constructor() {
    this.setupAutoUnlock();
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.applyMutedVolume(), this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
      this.masterGain = null;
    }
    return this.ctx;
  }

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

  public unlock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    if (this.unlocked && ctx.state === 'running') return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this.unlocked = true;
        this.maybeStartSequencer();
      }).catch(() => {
        // Safe no-op on headless or permissions block
      });
    } else {
      this.unlocked = true;
      this.maybeStartSequencer();
    }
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
   * Enable/disable background music. Silences the master bus immediately so
   * toggling is audible instantly, even mid-crossfade.
   */
  public setEnabled(on: boolean): void {
    this.enabled = on;
    this.applyMasterVolume();
    if (!on) {
      this.stopSequencer();
    } else {
      this.maybeStartSequencer();
    }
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
   * Call on every state sync / tick.
   */
  public updateZone(state: GameState): void {
    const zone = detectMusicZone(state);
    if (zone === this.currentZone) return;
    this.enterZone(zone);
  }

  private enterZone(zone: MusicZone): void {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const fromGain = this.currentZone ? this.getThemeGain(this.currentZone) : null;
      const toGain = this.getThemeGain(zone);

      if (fromGain) {
        fromGain.gain.linearRampToValueAtTime(fromGain.gain.value, now);
        fromGain.gain.linearRampToValueAtTime(0, now + CROSSFADE_SECONDS);
      }
      toGain.gain.setValueAtTime(0, now);
      toGain.gain.linearRampToValueAtTime(THEMES[zone].volume, now + CROSSFADE_SECONDS);

      this.currentZone = zone;
      this.stepIndex = 0;
      this.nextNoteTime = now;

      this.maybeStartSequencer();
    } catch {
      // Safe no-op
    }
  }

  private getThemeGain(zone: MusicZone): GainNode {
    const ctx = this.getContext();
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

  private maybeStartSequencer(): void {
    if (this.playing) return;
    const shouldPlay = this.enabled && this.unlocked && !!this.ctx && !!this.currentZone;
    if (!shouldPlay) return;
    this.playing = true;
    this.stepIndex = 0;
    this.nextNoteTime = this.ctx!.currentTime;
    this.tick();
  }

  private stopSequencer(): void {
    this.playing = false;
    if (this.raf !== null) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }

  private tick(): void {
    if (!this.playing || !this.ctx || !this.masterGain || !this.currentZone) {
      this.raf = null;
      return;
    }

    try {
      const now = this.ctx.currentTime;
      const theme = THEMES[this.currentZone];
      const spb = 60 / theme.bpm;

      while (this.nextNoteTime < now + LOOKAHEAD_SECONDS) {
        const note = theme.notes[this.stepIndex];
        if (note) {
          this.triggerNote(note, this.nextNoteTime, theme);
        }
        this.stepIndex = (this.stepIndex + 1) % theme.notes.length;
        this.nextNoteTime += spb * note.beats;
      }
    } catch {
      // Safe no-op: a bad note should never kill the sequencer.
    }

    this.raf = requestAnimationFrame(() => this.tick());
  }

  private triggerNote(note: MelodyNote, startTime: number, theme: ThemeDef): void {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    const gainNode = this.getThemeGain(this.currentZone ?? 'oakhaven');
    const dur = (60 / theme.bpm) * note.durBeats;

    try {
      switch (theme.instrument) {
        case 'flute': {
          this.playFlute(ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'lute': {
          this.playLute(ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'harp': {
          this.playHarp(ctx, gainNode, note.midi, startTime, dur);
          break;
        }
        case 'combat': {
          this.playCombatStab(ctx, gainNode, note.midi, startTime, dur * 0.55);
          break;
        }
      }
    } catch {
      // Safe no-op
    }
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

    // Gentle breath vibrato
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.6, startTime);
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
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(mtof(midi), startTime);
    osc.frequency.exponentialRampToValueAtTime(mtof(midi) * 0.997, startTime + 0.05);

    const peak = 0.42;
    const decay = Math.min(0.32, dur * 0.8);
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + decay);

    osc.connect(gain);
    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + decay + 0.05);

    this.trackVoice(osc, gain, startTime + decay + 0.1);
  }

  private playHarp(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number
  ): void {
    [midi, midi + 12].forEach((harmonic, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(mtof(harmonic), startTime);
      osc.frequency.exponentialRampToValueAtTime(mtof(harmonic) * 0.995, startTime + 0.06);

      const peak = i === 0 ? 0.4 : 0.18;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.3, dur));

      osc.connect(gain);
      gain.connect(out);
      osc.start(startTime);
      osc.stop(startTime + Math.min(0.3, dur) + 0.05);
      this.trackVoice(osc, gain, startTime + Math.min(0.3, dur) + 0.1);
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
    // Self-clean after the voice is clearly silent.
    if (typeof setTimeout === 'function') {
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
      }, Math.max(0, releaseAt - (this.ctx?.currentTime ?? 0)) * 1000 + 250);
    }
  }

  public dispose(): void {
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
    this.themeGains.clear();
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Safe no-op
      }
      this.masterGain = null;
    }
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        // Safe no-op
      }
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const musicPlayer = new MusicPlayer();
