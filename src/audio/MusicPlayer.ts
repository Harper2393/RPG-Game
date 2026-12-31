/**
 * Rich medieval fantasy background music sequencer.
 * 100% synthesized with Web Audio oscillators — no external audio assets.
 *
 * Instruments (multi-oscillator + filter, inspired by OSRS / Zelda / LotR):
 *  - lute / Celtic harp: layered triangle + sawtooth through a snappy
 *    low-pass filter with pluck decay, used for rolling arpeggios.
 *  - tin whistle / wooden flute: sine + 5 Hz vibrato LFO + soft swell.
 *  - French-horn / cello bass drone: warm low sine drone with slow swell.
 *  - medieval hand-drum: low sine pulse with fast decay.
 *
 * Five zone themes at ~100-120 BPM, each with 2-4 polyphonic voices:
 *  - Menu/Title:     heroic "Scape Main" theme — noble French-horn/brass
 *    swells, rolling Celtic harp arpeggios, timpani/hand-drum accents, and an
 *    uplifting medieval whistle melody (plays on the loading and character
 *    selection screens)
 *  - Oakhaven Keep:  flute lead + rolling harp + bass drone (Shire/Hyrule)
 *  - Wilderness Road: horn lead + brisk lute + bass drone (Fellowship/Hyrule Field)
 *  - Dawnport:       whistle lead + lute + bass drone (OSRS sea-shanty)
 *  - Combat:         minor-key battle ostinato + bass drone + hand drums
 *
 * The sequencer smoothly crossfades between zone themes based on the player's
 * world zone and combat state. The menu theme fades into the active world zone
 * theme the moment the player enters the game.
 *
 * Audio output: this player does NOT own an AudioContext. It routes through the
 * shared AudioEngine (one AudioContext + one master output, also used by the
 * SFX engine) so music and effects cannot get stuck on separate suspended
 * contexts. See src/audio/AudioEngine.ts.
 */

import { getAudioEngine } from './AudioEngine';
import type { GameState } from '../engine/types';
import { isInDawnportRegion } from '../data/dawnportRegion';
import { isPointInCellar, CELLAR_OFFSET_Y } from '../world/oakhavenCellar';

export type MusicZone = 'menu' | 'oakhaven' | 'dawnport' | 'wilderness' | 'combat';

export type Instrument = 'lute' | 'harp' | 'flute' | 'horn' | 'bass' | 'drums' | 'combat';

interface MelodyNote {
  midi: number;      // MIDI note number
  beats: number;     // delta beats from the previous note in this voice part
  durBeats: number;  // note length in beats
}

/** One polyphonic voice within a zone theme, with its own instrument & melody. */
interface VoicePart {
  instrument: Instrument;
  notes: MelodyNote[];
  volume: number; // relative gain within the theme (0..1)
}

interface ThemeEvent {
  absBeat: number; // absolute beat within the loop where this chord sounds
  notes: Array<{
    midi: number;
    durBeats: number;
    instrument: Instrument;
    partVolume: number;
  }>;
}

interface ThemeDef {
  bpm: number;
  volume: number; // gain into the music bus (0..1)
  loopBeats: number;
  parts: VoicePart[];
  /** Derived, sorted, merged chord timeline. Built once at module load. */
  events?: ThemeEvent[];
}

function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Flatten each voice part's delta-beat melody into a merged, sorted chord timeline. */
function buildThemeEvents(theme: ThemeDef): ThemeEvent[] {
  const raw: Array<{
    absBeat: number;
    midi: number;
    durBeats: number;
    instrument: Instrument;
    partVolume: number;
  }> = [];

  for (const part of theme.parts) {
    let abs = 0;
    for (const note of part.notes) {
      raw.push({
        absBeat: abs,
        midi: note.midi,
        durBeats: note.durBeats,
        instrument: part.instrument,
        partVolume: part.volume,
      });
      abs += note.beats;
    }
  }

  raw.sort((a, b) => a.absBeat - b.absBeat);

  const events: ThemeEvent[] = [];
  let i = 0;
  while (i < raw.length) {
    const beat = raw[i].absBeat;
    const chord: ThemeEvent['notes'] = [];
    while (i < raw.length && raw[i].absBeat === beat) {
      const r = raw[i];
      chord.push({
        midi: r.midi,
        durBeats: r.durBeats,
        instrument: r.instrument,
        partVolume: r.partVolume,
      });
      i++;
    }
    events.push({ absBeat: beat, notes: chord });
  }
  return events;
}

/**
 * Zone themes. All in comfortable folk registers, looping seamlessly so the
 * sequencer can repeat them indefinitely. Every theme is 2-3 part polyphony.
 */
export const THEMES: Record<MusicZone, ThemeDef> = {
  // Heroic "Scape Main" title/menu theme: OSRS main-menu grandeur meets
  // LotR-fellowship nobility. C major, stately 120 BPM heroic march, 16-beat loop.
  // Chord progression: C – G – Am – F (I–V–vi–IV).
  menu: {
    bpm: 120,
    volume: 0.10,
    loopBeats: 16,
    parts: [
      {
        // Noble French-horn/brass swells: sustained root notes with a slow,
        // warm swell, one chord per bar.
        instrument: 'horn',
        volume: 1.0,
        notes: [
          { midi: 60, beats: 0, durBeats: 4 },   // C4
          { midi: 67, beats: 4, durBeats: 4 },   // G4
          { midi: 69, beats: 4, durBeats: 4 },   // A4
          { midi: 65, beats: 4, durBeats: 4 },   // F4
        ],
      },
      {
        // Rolling Celtic harp arpeggios across each chord.
        instrument: 'harp',
        volume: 0.75,
        notes: [
          // C major (beats 0-4)
          { midi: 60, beats: 0, durBeats: 0.5 },  // C4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 72, beats: 0.5, durBeats: 0.5 }, // C5
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 60, beats: 0.5, durBeats: 0.5 }, // C4
          { midi: 60, beats: 0.5, durBeats: 1 },   // C4
          // G major (beats 4-8)
          { midi: 67, beats: 0, durBeats: 0.5 },  // G4
          { midi: 71, beats: 0.5, durBeats: 0.5 }, // B4
          { midi: 74, beats: 0.5, durBeats: 0.5 }, // D5
          { midi: 79, beats: 0.5, durBeats: 0.5 }, // G5
          { midi: 74, beats: 0.5, durBeats: 0.5 }, // D5
          { midi: 71, beats: 0.5, durBeats: 0.5 }, // B4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 67, beats: 0.5, durBeats: 1 },   // G4
          // A minor (beats 8-12)
          { midi: 57, beats: 0, durBeats: 0.5 },  // A3
          { midi: 60, beats: 0.5, durBeats: 0.5 }, // C4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 69, beats: 0.5, durBeats: 0.5 }, // A4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 60, beats: 0.5, durBeats: 0.5 }, // C4
          { midi: 57, beats: 0.5, durBeats: 0.5 }, // A3
          { midi: 57, beats: 0.5, durBeats: 1 },   // A3
          // F major (beats 12-16)
          { midi: 65, beats: 0, durBeats: 0.5 },  // F4
          { midi: 69, beats: 0.5, durBeats: 0.5 }, // A4
          { midi: 72, beats: 0.5, durBeats: 0.5 }, // C5
          { midi: 77, beats: 0.5, durBeats: 0.5 }, // F5
          { midi: 72, beats: 0.5, durBeats: 0.5 }, // C5
          { midi: 69, beats: 0.5, durBeats: 0.5 }, // A4
          { midi: 65, beats: 0.5, durBeats: 0.5 }, // F4
          { midi: 65, beats: 0.5, durBeats: 1 },   // F4
        ],
      },
      {
        // Uplifting medieval whistle (tin whistle) lead melody.
        instrument: 'flute',
        volume: 1.0,
        notes: [
          { midi: 60, beats: 0, durBeats: 2 },   // C4
          { midi: 62, beats: 2, durBeats: 1 },   // D4
          { midi: 64, beats: 1, durBeats: 1 },   // E4
          { midi: 67, beats: 1, durBeats: 2 },   // G4
          { midi: 69, beats: 2, durBeats: 2 },   // A4
          { midi: 67, beats: 2, durBeats: 2 },   // G4
          { midi: 64, beats: 2, durBeats: 1 },   // E4
          { midi: 62, beats: 1, durBeats: 1 },   // D4
          { midi: 60, beats: 1, durBeats: 2 },   // C4
          { midi: 64, beats: 2, durBeats: 1 },   // E4
          { midi: 60, beats: 1, durBeats: 1 },   // C4
        ],
      },
      {
        // Timpani/hand-drum accents on the downbeats and offbeats.
        instrument: 'drums',
        volume: 0.55,
        notes: [
          { midi: 36, beats: 0, durBeats: 0.2 },   // timpani downbeat
          { midi: 40, beats: 2, durBeats: 0.2 },   // hand drum
          { midi: 36, beats: 4, durBeats: 0.2 },   // timpani
          { midi: 40, beats: 6, durBeats: 0.2 },
          { midi: 36, beats: 8, durBeats: 0.2 },   // timpani
          { midi: 40, beats: 10, durBeats: 0.2 },  // hand drum
          { midi: 36, beats: 12, durBeats: 0.2 },  // timpani
          { midi: 40, beats: 14, durBeats: 0.2 },
        ],
      },
    ],
  },
  oakhaven: {
    // Peaceful regal theme: lyrical flute over rolling Celtic harp, warm bass.
    // C major, Shire / Hyrule Castle feel.
    bpm: 120,
    volume: 0.10,
    loopBeats: 8,
    parts: [
      {
        instrument: 'flute',
        volume: 1.0,
        notes: [
          { midi: 60, beats: 0, durBeats: 2 }, // C4
          { midi: 64, beats: 2, durBeats: 2 }, // E4
          { midi: 67, beats: 2, durBeats: 2 }, // G4
          { midi: 69, beats: 2, durBeats: 2 }, // A4
        ],
      },
      {
        instrument: 'harp',
        volume: 0.75,
        notes: [
          { midi: 60, beats: 0, durBeats: 0.5 },  // C4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 72, beats: 0.5, durBeats: 0.5 }, // C5
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 60, beats: 0.5, durBeats: 1 },   // C4
          { midi: 64, beats: 1, durBeats: 0.5 },   // E4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 72, beats: 0.5, durBeats: 1 },   // C5
          { midi: 67, beats: 1, durBeats: 0.5 },   // G4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 60, beats: 0.5, durBeats: 1.5 }, // C4
        ],
      },
      {
        instrument: 'bass',
        volume: 0.45,
        notes: [{ midi: 48, beats: 0, durBeats: 8 }], // C3 drone
      },
    ],
  },
  wilderness: {
    // Adventurous folk melody: heroic horn over brisk lute, low drone.
    // D mixolydian, Fellowship / Hyrule Field feel.
    bpm: 120,
    volume: 0.09,
    loopBeats: 8,
    parts: [
      {
        instrument: 'horn',
        volume: 1.0,
        notes: [
          { midi: 62, beats: 0, durBeats: 2 }, // D4
          { midi: 67, beats: 2, durBeats: 2 }, // G4
          { midi: 69, beats: 2, durBeats: 2 }, // A4
          { midi: 72, beats: 2, durBeats: 2 }, // D5
        ],
      },
      {
        instrument: 'lute',
        volume: 0.8,
        notes: [
          { midi: 62, beats: 0, durBeats: 0.5 },  // D4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 62, beats: 0.5, durBeats: 0.5 }, // D4
          { midi: 59, beats: 0.5, durBeats: 0.5 }, // B3
          { midi: 57, beats: 0.5, durBeats: 0.5 }, // A3
          { midi: 59, beats: 0.5, durBeats: 0.5 }, // B3
          { midi: 62, beats: 0.5, durBeats: 1 },   // D4
          { midi: 64, beats: 1, durBeats: 0.5 },   // E4
          { midi: 66, beats: 0.5, durBeats: 0.5 }, // F#4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 62, beats: 0.5, durBeats: 0.5 }, // D4
          { midi: 60, beats: 0.5, durBeats: 0.5 }, // C4
          { midi: 62, beats: 0.5, durBeats: 1 },   // D4
        ],
      },
      {
        instrument: 'bass',
        volume: 0.45,
        notes: [{ midi: 50, beats: 0, durBeats: 8 }], // D2 drone
      },
    ],
  },
  dawnport: {
    // Coastal sea-shanty: jaunty whistle over strumming lute, low drone.
    // G major, Old School RuneScape Dawnport / Lumbridge feel.
    bpm: 120,
    volume: 0.10,
    loopBeats: 9,
    parts: [
      {
        instrument: 'flute',
        volume: 1.0,
        notes: [
          { midi: 67, beats: 0, durBeats: 1.5 }, // G4
          { midi: 69, beats: 1.5, durBeats: 1.5 }, // A4
          { midi: 67, beats: 1.5, durBeats: 1.5 }, // G4
          { midi: 64, beats: 1.5, durBeats: 1.5 }, // E4
          { midi: 62, beats: 1, durBeats: 1 },     // D4
          { midi: 64, beats: 1, durBeats: 1 },     // E4
          { midi: 62, beats: 1, durBeats: 1.5 },   // D4
        ],
      },
      {
        instrument: 'lute',
        volume: 0.7,
        notes: [
          { midi: 67, beats: 0, durBeats: 0.5 },  // G4
          { midi: 69, beats: 0.5, durBeats: 0.5 }, // A4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 62, beats: 0.5, durBeats: 1 },   // D4
          { midi: 64, beats: 1, durBeats: 0.5 },   // E4
          { midi: 67, beats: 0.5, durBeats: 0.5 }, // G4
          { midi: 69, beats: 0.5, durBeats: 0.5 }, // A4
          { midi: 67, beats: 0.5, durBeats: 1 },   // G4
          { midi: 64, beats: 0.5, durBeats: 0.5 }, // E4
          { midi: 62, beats: 0.5, durBeats: 1 },   // D4
          { midi: 64, beats: 1, durBeats: 0.5 },   // E4
          { midi: 62, beats: 0.5, durBeats: 1.5 }, // D4
        ],
      },
      {
        instrument: 'bass',
        volume: 0.45,
        notes: [{ midi: 55, beats: 0, durBeats: 9 }], // G2 drone
      },
    ],
  },
  combat: {
    // Driving minor-key battle ostinato with hand-drum pulses.
    // D minor, tense Fellowship-in-battle feel.
    bpm: 120,
    volume: 0.14,
    loopBeats: 4,
    parts: [
      {
        instrument: 'combat',
        volume: 1.0,
        notes: [
          { midi: 62, beats: 0, durBeats: 0.35 },  // D4
          { midi: 62, beats: 0.4, durBeats: 0.35 }, // D4
          { midi: 59, beats: 0.8, durBeats: 0.35 }, // B3
          { midi: 59, beats: 1.2, durBeats: 0.35 }, // B3
          { midi: 57, beats: 1.6, durBeats: 0.35 }, // A3
          { midi: 57, beats: 2, durBeats: 0.35 },   // A3
          { midi: 60, beats: 2.4, durBeats: 0.35 }, // C4
          { midi: 62, beats: 2.8, durBeats: 0.35 }, // D4
          { midi: 64, beats: 3.2, durBeats: 0.35 }, // E4
          { midi: 62, beats: 3.6, durBeats: 0.4 },  // D4
        ],
      },
      {
        instrument: 'bass',
        volume: 0.6,
        notes: [
          { midi: 50, beats: 0, durBeats: 2 }, // D2
          { midi: 50, beats: 2, durBeats: 2 }, // D2
        ],
      },
      {
        instrument: 'drums',
        volume: 0.7,
        notes: [
          { midi: 36, beats: 0, durBeats: 0.2 },   // C2 kick
          { midi: 36, beats: 0.5, durBeats: 0.2 }, // C2 kick
          { midi: 38, beats: 1, durBeats: 0.2 },   // D2 snare
          { midi: 36, beats: 1.5, durBeats: 0.2 }, // C2 kick
          { midi: 38, beats: 2, durBeats: 0.2 },   // D2 snare
          { midi: 36, beats: 2.5, durBeats: 0.2 }, // C2 kick
          { midi: 38, beats: 3, durBeats: 0.2 },   // D2 snare
          { midi: 36, beats: 3.5, durBeats: 0.2 }, // C2 kick
        ],
      },
    ],
  },
};

// Build the merged event timelines once.
for (const theme of Object.values(THEMES)) {
  theme.events = buildThemeEvents(theme);
}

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
  const y = state.playerY;
  // Underground cellar is part of Oakhaven Keep: never report it as
  // wilderness/King's Road. The cellar sits at CELLAR_OFFSET_Y (-18) within
  // CELLAR_BOUNDS, so check Y elevation before the Dawnport/keep tests.
  if (y <= CELLAR_OFFSET_Y + 0.5 && isPointInCellar(x, z)) return 'oakhaven';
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

  // Sequencer state (per-zone event timeline).
  private events: ThemeEvent[] = [];
  private eventIndex = 0;
  private nextEventTime = 0;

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

  private currentTheme(): ThemeDef {
    return THEMES[this.currentZone ?? 'oakhaven'];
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
    this.events = this.currentTheme().events!;
    this.eventIndex = 0;

    const graph = this.syncGraph();
    if (!graph) {
      // No audio graph yet (e.g. constructed before the first gesture). Keep
      // the zone; the first start fades the new theme in.
      this.startupThemePending = true;
      this.nextEventTime = 0;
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
    toGain.gain.linearRampToValueAtTime(this.currentTheme().volume, now + CROSSFADE_SECONDS);

    this.nextEventTime = now;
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
    this.eventIndex = 0;
    this.nextEventTime = graph.ctx.currentTime;

    if (this.startupThemePending && this.currentZone) {
      const now = graph.ctx.currentTime;
      const gain = this.getThemeGain(this.currentZone);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(
        this.currentTheme().volume,
        now + CROSSFADE_SECONDS,
      );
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
    this.eventIndex = 0;
    this.nextEventTime = 0;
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

      // If the tab was backgrounded or the context was suspended, nextEventTime
      // can fall far behind. Resync instead of bursting stale notes into the
      // past (which would play truncated and be torn down as silent).
      if (this.nextEventTime < now - 0.25) {
        this.eventIndex = 0;
        this.nextEventTime = now;
      }

      const theme = this.currentTheme();
      const spb = 60 / theme.bpm;
      if (this.events.length === 0) return;

      let scheduled = 0;
      while (this.nextEventTime < now + LOOKAHEAD_SECONDS) {
        const ev = this.events[this.eventIndex];
        if (ev) {
          for (const note of ev.notes) {
            this.triggerNote(note, this.nextEventTime, theme);
          }
        }
        // Advance to the next event (wrapping at the end of the loop).
        const nextIndex = (this.eventIndex + 1) % this.events.length;
        const nextEv = this.events[nextIndex];
        let deltaBeats: number;
        if (nextIndex === 0) {
          // Wrapping to the start of the loop.
          deltaBeats = theme.loopBeats - ev.absBeat;
        } else {
          deltaBeats = nextEv.absBeat - ev.absBeat;
        }
        this.eventIndex = nextIndex;
        this.nextEventTime += spb * deltaBeats;
        // Hard guard against a runaway catch-up loop.
        if (++scheduled > 512) {
          this.nextEventTime = now + LOOKAHEAD_SECONDS;
          break;
        }
      }
    } catch {
      // Safe no-op: a bad note should never kill the sequencer.
    }

    this.scheduleTick();
  }

  private triggerNote(note: ThemeEvent['notes'][number], startTime: number, theme: ThemeDef): void {
    const graph = this.syncGraph();
    if (!graph || !this.masterGain) return;
    if (!Number.isFinite(note.midi) || !Number.isFinite(startTime) || note.durBeats <= 0) return;
    // Never schedule audio into the past: a stale note would be truncated and,
    // before the resync guard, torn down immediately as silent.
    if (startTime < graph.ctx.currentTime - 0.05) return;

    const gainNode = this.getThemeGain(this.currentZone ?? 'oakhaven');
    const dur = (60 / theme.bpm) * note.durBeats;

    try {
      switch (note.instrument) {
        case 'flute': {
          this.playFlute(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'horn': {
          this.playHorn(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'lute': {
          this.playLute(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'harp': {
          this.playHarp(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'bass': {
          this.playBass(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'drums': {
          this.playDrums(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
          break;
        }
        case 'combat': {
          this.playCombat(graph.ctx, gainNode, note.midi, startTime, dur, note.partVolume);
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

  /* ---------------------------------------------------------------- *
   * Instruments                                                      *
   * ---------------------------------------------------------------- */

  /**
   * Lyrical tin whistle / wooden flute: sine + 5 Hz vibrato LFO + soft swell.
   */
  private playFlute(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(mtof(midi), startTime);

    // Breath vibrato (5 Hz) — a flute's signature modulation.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.0, startTime);
    lfoGain.gain.setValueAtTime(2.0, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Soft swell attack, gentle release.
    const peak = 0.30 * partVolume;
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.09);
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

  /**
   * Heroic French-horn lead: layered sawtooth + square with a warm swell and a
   * gentle low-pass, used for the wilderness battle-march theme.
   */
  private playHorn(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    const freq = mtof(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, startTime);
    filter.Q.value = 0.8;
    filter.connect(out);

    const voices: [OscillatorNode, GainNode][] = [
      [ctx.createOscillator(), ctx.createGain()],
      [ctx.createOscillator(), ctx.createGain()],
    ];
    voices.forEach(([osc, g], i) => {
      osc.type = i === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq * (i === 0 ? 1 : 1.005), startTime);
      const peak = (i === 0 ? 0.34 : 0.22) * partVolume;
      g.gain.setValueAtTime(0, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.1);
      this.trackVoice(osc, g, startTime + dur + 0.1);
    });
  }

  /**
   * Plucked lute / Celtic harp: layered triangle + sawtooth through a snappy
   * low-pass filter with fast pluck decay.
   */
  private playPlucked(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
    { lpStart, lpEnd, lpQ, attack, peak, decay }: {
      lpStart: number;
      lpEnd: number;
      lpQ: number;
      attack: number;
      peak: number;
      decay: number;
    },
  ): void {
    const freq = mtof(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lpStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(lpEnd, startTime + decay);
    filter.Q.value = lpQ;
    filter.connect(out);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0, startTime);
    envGain.gain.linearRampToValueAtTime(peak, startTime + attack);
    envGain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(decay, dur));
    envGain.connect(filter);

    const len = Math.min(decay, dur) + 0.05;
    const oscs: [OscillatorNode, GainNode][] = [
      [ctx.createOscillator(), ctx.createGain()],
      [ctx.createOscillator(), ctx.createGain()],
    ];
    const types: OscillatorType[] = ['triangle', 'sawtooth'];
    const mul = [1, 1.5]; // octave + fifth-ish harmonic
    const gains = [0.6, 0.3];
    types.forEach((t, i) => {
      const [osc, g] = oscs[i];
      osc.type = t;
      osc.frequency.setValueAtTime(freq * mul[i], startTime);
      g.gain.value = gains[i] * partVolume;
      osc.connect(g);
      g.connect(envGain);
      osc.start(startTime);
      osc.stop(startTime + len);
      this.trackVoice(osc, g, startTime + len + 0.1);
    });
    this.trackVoice(oscs[0][0], envGain, startTime + len + 0.1);
  }

  private playLute(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    this.playPlucked(ctx, out, midi, startTime, dur, partVolume, {
      lpStart: 2600,
      lpEnd: 360,
      lpQ: 1.2,
      attack: 0.006,
      peak: 0.34 * partVolume,
      decay: 0.3,
    });
  }

  private playHarp(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    this.playPlucked(ctx, out, midi, startTime, dur, partVolume, {
      lpStart: 3200,
      lpEnd: 550,
      lpQ: 0.9,
      attack: 0.01,
      peak: 0.30 * partVolume,
      decay: 0.35,
    });
  }

  /**
   * Warm low French-horn / cello bass drone: sine with slow swell and a gentle
   * low-pass shelf.
   */
  private playBass(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, startTime);
    filter.Q.value = 0.7;
    filter.connect(out);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(mtof(midi), startTime);

    const peak = 0.17 * partVolume;
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.1);

    this.trackVoice(osc, gain, startTime + dur + 0.1);
  }

  /**
   * Soft medieval hand-drum pulse: low sine thud with fast decay.
   */
  private playDrums(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    const freq = mtof(midi);
    const len = Math.min(0.18, dur);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.45 * partVolume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + len);

    osc.connect(gain);
    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + len + 0.05);

    this.trackVoice(osc, gain, startTime + len + 0.1);
  }

  /**
   * Driving minor-key battle ostinato: detuned sawtooth stab, short and tense.
   */
  private playCombat(
    ctx: AudioContext,
    out: GainNode,
    midi: number,
    startTime: number,
    dur: number,
    partVolume: number,
  ): void {
    const freq = mtof(midi);
    const len = Math.min(0.3, dur);

    // Two detuned sawtooths for a buzzy, martial bite.
    const oscs: [OscillatorNode, GainNode][] = [
      [ctx.createOscillator(), ctx.createGain()],
      [ctx.createOscillator(), ctx.createGain()],
    ];
    oscs.forEach(([osc, g], i) => {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * (i === 0 ? 1 : 1.006), startTime);
      const peak = (i === 0 ? 0.45 : 0.3) * partVolume;
      g.gain.setValueAtTime(0, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + len);
      osc.connect(g);
      g.connect(out);
      osc.start(startTime);
      osc.stop(startTime + len + 0.05);
      this.trackVoice(osc, g, startTime + len + 0.1);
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
    this.events = [];
    this.eventIndex = 0;
    this.nextEventTime = 0;
  }

  /** Exposed for diagnostics/tests: shared context and this player's bus. */
  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  get outputBus(): GainNode | null {
    return this.masterGain;
  }
}
