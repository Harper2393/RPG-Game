// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, getAudioEngine } from '../src/audio/AudioEngine';
import {
  MUSIC_TEST_CHORD_FREQS,
  MusicPlayer
} from '../src/audio/MusicPlayer';
import { SoundEffects } from '../src/audio/SoundEffects';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { HudController } from '../src/ui/HudController';
import {
  FakeAudioContext,
  FakeGainNode,
  FakeOscillatorNode,
  maxGainToDestination,
  resetFakeContextOptions,
  setNextFakeContextOptions
} from './helpers/fakeAudioContext';

function installFake(options: { startRunning?: boolean; allowResume?: boolean } = {}): void {
  AudioEngine.resetForTests();
  resetFakeContextOptions();
  setNextFakeContextOptions(options);
  window.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
  delete (window as { webkitAudioContext?: unknown }).webkitAudioContext;
}

function sharedContext(): FakeAudioContext {
  const ctx = getAudioEngine()?.context;
  if (!(ctx instanceof FakeAudioContext)) throw new Error('shared audio graph was not created');
  return ctx;
}

function trySharedContext(): FakeAudioContext | null {
  const ctx = getAudioEngine()?.context;
  return ctx instanceof FakeAudioContext ? ctx : null;
}

function advanceAndTick(ctx: FakeAudioContext, music: MusicPlayer, seconds: number): void {
  ctx.advance(seconds);
  (music as unknown as { tick: () => void }).tick();
}

function isLfo(osc: FakeOscillatorNode): boolean {
  if (osc.startedAt === null) return false;
  // The flute's breath vibrato LFO runs at 5.0 Hz; no musical note does.
  return Math.abs(osc.frequency.valueAt(osc.startedAt) - 5.0) < 0.01;
}

function isChordOsc(osc: FakeOscillatorNode): boolean {
  if (osc.startedAt === null) return false;
  const freq = osc.frequency.valueAt(osc.startedAt);
  return MUSIC_TEST_CHORD_FREQS.some((f) => Math.abs(f - freq) < 0.01);
}

function chordOscillators(ctx: FakeAudioContext): FakeOscillatorNode[] {
  return ctx.oscillators.filter(isChordOsc);
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function gainValue(gain: GainNode | null, time: number): number {
  return (gain as unknown as FakeGainNode).gain.valueAt(time);
}

function fakeMusic(enabled = false): MusicPlayer {
  const music = new MusicPlayer();
  music.setEnabled(enabled);
  return music;
}

describe('shared audio graph (AudioEngine)', () => {
  beforeEach(() => {
    installFake({ startRunning: true });
    // Deterministic scheduler: tests drive tick() manually instead of relying on
    // rAF firing in jsdom.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => 0);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    AudioEngine.resetForTests();
  });

  it('routes SFX and music through one AudioContext and one master output', async () => {
    installFake({ startRunning: true });
    const sfx = new SoundEffects();
    const music = new MusicPlayer();

    sfx.unlock(); // creates + resumes the shared context
    music.setEnabled(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();

    const engine = getAudioEngine()!;
    const ctx = sharedContext();
    expect(ctx.state).toBe('running');

    expect(sfx.audioContext).toBe(ctx);
    expect(music.audioContext).toBe(ctx);
    expect(sfx.outputBus).not.toBeNull();
    expect(music.outputBus).not.toBeNull();
    expect(sfx.outputBus).not.toBe(music.outputBus); // independent volume/mute buses
    expect((sfx.outputBus as unknown as FakeGainNode).connections).toContain(engine.master!);
    expect((music.outputBus as unknown as FakeGainNode).connections).toContain(engine.master!);
    expect((engine.master as unknown as FakeGainNode).connections).toContain(ctx.destination);
    expect(ctx.destination.connections).toEqual([]);

    // SFX still plays and reaches the destination after the refactor.
    const before = ctx.oscillators.length;
    sfx.playUiClick();
    expect(ctx.oscillators.length).toBe(before + 1);
    const sfxOsc = ctx.oscillators[ctx.oscillators.length - 1];
    expect(sfxOsc.startedAt).not.toBeNull();
    expect(
      maxGainToDestination(sfxOsc, ctx.destination, (sfxOsc.startedAt ?? 0) + 0.01)
    ).toBeGreaterThan(0.005);
  });

  it('plays an immediate test chord when music is toggled on (running context)', () => {
    installFake({ startRunning: true });
    const sfx = new SoundEffects();
    sfx.unlock(); // shared context exists and is running
    const music = new MusicPlayer();

    music.setEnabled(false);
    music.setZone('oakhaven');
    expect(music.isEnabled()).toBe(false);

    music.setEnabled(true); // synchronous path: context already running
    const ctx = sharedContext();
    const chord = chordOscillators(ctx);
    expect(chord).toHaveLength(4);
    expect(chord.map((o) => Math.round(o.frequency.valueAt(o.startedAt!)))).toEqual(
      MUSIC_TEST_CHORD_FREQS.map((f) => Math.round(f))
    );
    for (const osc of chord) {
      expect(maxGainToDestination(osc, ctx.destination, (osc.startedAt ?? 0) + 0.05)).toBeGreaterThan(
        0.01
      );
    }

    // The sequencer also started (oakhaven flute, MIDI 60 = C4 261.63 Hz).
    const firstNote = ctx.oscillators.find(
      (o) => o.type === 'sine' && !isLfo(o) && Math.abs(o.frequency.valueAt(o.startedAt ?? 0) - 261.63) < 0.01
    );
    expect(firstNote).toBeDefined();
    expect(music.isEnabled()).toBe(true);
  });

  it('resumes a suspended shared context when music is toggled on', async () => {
    installFake({ startRunning: false, allowResume: true });
    const music = new MusicPlayer();
    music.setEnabled(false);
    music.setZone('oakhaven');
    expect(trySharedContext()).toBeNull(); // no context created before a gesture

    music.setEnabled(true);
    await flush();

    const ctx = sharedContext();
    expect(ctx.state).toBe('running');
    expect(ctx.resumeCalls).toBe(1);
    expect(music.isUnlocked()).toBe(true);
    expect(chordOscillators(ctx)).toHaveLength(4);
  });

  it('keeps music pending when resume is blocked, then starts after a later gesture', async () => {
    installFake({ startRunning: false, allowResume: false });
    const music = new MusicPlayer();
    music.setEnabled(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();

    const ctx = sharedContext();
    expect(ctx.state).toBe('suspended');
    expect(music.isEnabled()).toBe(true);
    expect(chordOscillators(ctx)).toHaveLength(0); // nothing scheduled into a suspended ctx

    // A later user gesture allows the resume; the pending confirmation chord plays.
    ctx.allowResume = true;
    music.unlock();
    await flush();
    expect(ctx.state).toBe('running');
    expect(music.isUnlocked()).toBe(true);
    expect(chordOscillators(ctx)).toHaveLength(4);
  });

  it('does not retrigger the chord when already enabled and stops scheduling when disabled', async () => {
    installFake({ startRunning: true });
    const music = fakeMusic(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();
    expect(chordOscillators(ctx)).toHaveLength(4);

    music.setEnabled(true); // already on: no second chord
    expect(chordOscillators(ctx)).toHaveLength(4);

    const before = ctx.oscillators.length;
    music.setEnabled(false);
    advanceAndTick(ctx, music, 1);
    expect(ctx.oscillators.length).toBe(before); // no new notes scheduled
    expect(music.isEnabled()).toBe(false);
  });

  it('schedules notes with non-zero gain to the destination across zone crossfades', async () => {
    installFake({ startRunning: true });
    const music = fakeMusic(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    const switchTimes: number[] = [0];
    for (let i = 0; i < 40; i++) advanceAndTick(ctx, music, 0.1); // oakhaven
    switchTimes.push(ctx.currentTime);
    music.updateZone({ combat: null, playerX: 100, playerZ: 0 } as never); // dawnport
    for (let i = 0; i < 40; i++) advanceAndTick(ctx, music, 0.1);
    switchTimes.push(ctx.currentTime);
    music.updateZone({ combat: { enemyId: 'rat' }, playerX: 0, playerZ: 0 } as never); // combat
    for (let i = 0; i < 30; i++) advanceAndTick(ctx, music, 0.1);

    expect(ctx.oscillators.length).toBeGreaterThan(10);
    // Skip notes that started while a new theme is still crossfading in
    // (1.4s fade): their bus gain is intentionally near zero at the very
    // start of the note. Every other note must reach the destination loudly.
    const crossfadeSeconds = 1.5;
    for (const osc of ctx.oscillators) {
      if (osc.startedAt === null || isLfo(osc)) continue;
      const duringCrossfade = switchTimes.some(
        (switchTime) =>
          osc.startedAt! > switchTime - 0.6 &&
          osc.startedAt! < switchTime + crossfadeSeconds
      );
      if (duringCrossfade) continue;
      // Evaluate shortly after the note starts, where its envelope has peaked.
      expect(maxGainToDestination(osc, ctx.destination, osc.startedAt + 0.02)).toBeGreaterThan(
        1e-4
      );
    }

    expect(gainValue(music.outputBus, ctx.currentTime)).toBeCloseTo(0.5);
    expect(gainValue(getAudioEngine()!.master, ctx.currentTime)).toBe(1);
  });

  it('uses the AudioContext clock and resyncs instead of scheduling stale notes', async () => {
    installFake({ startRunning: true });
    const music = fakeMusic(false);
    music.setZone('wilderness');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    const starts = ctx.oscillators.filter((o) => o.startedAt !== null).map((o) => o.startedAt!);
    expect(starts.length).toBeGreaterThan(0);
    const firstStart = Math.min(...starts);
    // Scheduled from ctx.currentTime (≈0 at first tick), not Date.now() (~1.7e12).
    expect(firstStart).toBeGreaterThanOrEqual(0);
    expect(firstStart).toBeLessThan(1);
    expect(Math.abs(firstStart - Date.now())).toBeGreaterThan(1_000_000);

    // Simulate a backgrounded tab: the context clock jumps far ahead while the
    // scheduler is not running. The next tick must resync and only schedule
    // notes in the future/present.
    const before = ctx.oscillators.length;
    ctx.advance(30);
    (music as unknown as { tick: () => void }).tick();
    const newOscillators = ctx.oscillators.slice(before);
    expect(newOscillators.length).toBeGreaterThan(0);
    for (const osc of newOscillators) {
      expect(osc.startedAt!).toBeGreaterThanOrEqual(ctx.currentTime - 0.05);
      expect(osc.startedAt!).toBeLessThanOrEqual(ctx.currentTime + 0.1);
    }
  });

  it('tracks valid zone coordinates every frame and ignores invalid ones', async () => {
    installFake({ startRunning: true });
    const music = fakeMusic(false);
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    const state = (playerX: number, playerZ: number, combat: unknown = null) =>
      ({ combat, playerX, playerZ }) as never;

    music.updateZone(state(0, 0));
    expect(music.currentZoneName()).toBe('oakhaven');

    // Frame-by-frame movement (what main.ts now drives every frame).
    for (let i = 0; i < 10; i++) {
      advanceAndTick(ctx, music, 0.1);
      music.updateZone(state(100, 0));
    }
    expect(music.currentZoneName()).toBe('dawnport');

    // Combat overrides position.
    music.updateZone(state(0, 0, { enemyId: 'rat' }));
    expect(music.currentZoneName()).toBe('combat');

    // Invalid coordinates must not switch themes.
    const before = music.currentZoneName();
    music.updateZone(state(Number.NaN, 0));
    expect(music.currentZoneName()).toBe(before);
    music.updateZone(state(0, Number.POSITIVE_INFINITY));
    expect(music.currentZoneName()).toBe(before);

    // Still playing after all that (no stopped sequencer / silence).
    const count = ctx.oscillators.length;
    advanceAndTick(ctx, music, 0.5);
    expect(ctx.oscillators.length).toBeGreaterThan(count);
  });

  it('dispose leaves the shared context and SFX output intact', async () => {
    installFake({ startRunning: true });
    const sfx = new SoundEffects();
    const music = new MusicPlayer();
    sfx.unlock();
    music.setEnabled(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    music.dispose();
    expect(ctx.state).toBe('running');
    expect(ctx.closeCalls).toBe(0);

    const before = ctx.oscillators.length;
    sfx.playUiClick();
    expect(ctx.oscillators.length).toBe(before + 1);
    const last = ctx.oscillators[ctx.oscillators.length - 1];
    expect(maxGainToDestination(last, ctx.destination, (last.startedAt ?? 0) + 0.01)).toBeGreaterThan(
      0.005
    );
  });

  it('keeps SFX and music volume/mute independent on the shared chain', async () => {
    installFake({ startRunning: true });
    const sfx = new SoundEffects();
    const music = new MusicPlayer();
    sfx.unlock();
    music.setEnabled(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    sfx.setMuted(true);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBe(0);
    expect(gainValue(music.outputBus, ctx.currentTime)).toBeCloseTo(0.5);

    sfx.setMuted(false);
    sfx.setMasterVolume(0.2);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(0.2);
    expect(gainValue(music.outputBus, ctx.currentTime)).toBeCloseTo(0.5);

    // Music keeps scheduling and stays audible while SFX is muted.
    // Use the faster wilderness motif so a 0.5s window contains notes.
    music.updateZone({ combat: null, playerX: 40, playerZ: 0 } as never);
    const before = ctx.oscillators.length;
    sfx.setMuted(true);
    advanceAndTick(ctx, music, 0.5);
    expect(ctx.oscillators.length).toBeGreaterThan(before);
  });
});

describe('medieval instruments & polyphony', () => {
  beforeEach(() => {
    installFake({ startRunning: true });
    // Deterministic scheduler: tests drive tick() manually instead of relying on
    // rAF firing in jsdom.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => 0);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    AudioEngine.resetForTests();
  });

  it('layers flute, harp, and bass into a polyphonic oakhaven chord at loop start', () => {
    const music = fakeMusic(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    void flush();
    const ctx = sharedContext();

    // Flute lead: sine at C4 (261.63 Hz), breath-vibrato LFO at 5 Hz.
    const flute = ctx.oscillators.find(
      (o) =>
        o.type === 'sine' &&
        !isLfo(o) &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 261.63) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(flute).toBeDefined();
    expect(
      ctx.oscillators.some(isLfo),
      'expected a 5 Hz flute vibrato LFO to be running',
    ).toBe(true);

    // Harp: layered plucked triangle/sawtooth at C4 (261.63 Hz).
    const harp = ctx.oscillators.find(
      (o) =>
        (o.type === 'triangle' || o.type === 'sawtooth') &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 261.63) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(harp).toBeDefined();

    // Bass drone: sine at C3 (130.81 Hz).
    const bass = ctx.oscillators.find(
      (o) =>
        o.type === 'sine' &&
        !isLfo(o) &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 130.81) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(bass).toBeDefined();

    // Three distinct voices fired at the same beat -> polyphony.
    expect([flute, harp, bass].every(Boolean)).toBe(true);
  });

  it('wilderness uses a heroic horn lead over brisk lute', () => {
    const music = fakeMusic(false);
    music.setZone('wilderness');
    music.setEnabled(true);
    void flush();
    const ctx = sharedContext();

    // Horn lead: layered sawtooth + square at D4 (293.66 Hz).
    const horn = ctx.oscillators.some(
      (o) =>
        (o.type === 'sawtooth' || o.type === 'square') &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 293.66) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(horn).toBe(true);

    // Lute: plucked triangle/sawtooth at D4 (293.66 Hz).
    const lute = ctx.oscillators.some(
      (o) =>
        (o.type === 'triangle' || o.type === 'sawtooth') &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 293.66) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(lute).toBe(true);
  });

  it('combat plays a minor-key sawtooth ostinato with hand-drum pulses', () => {
    const music = fakeMusic(false);
    music.setZone('combat');
    music.setEnabled(true);
    void flush();
    const ctx = sharedContext();

    // Combat ostinato: sawtooth stab at D4 (293.66 Hz).
    const stab = ctx.oscillators.some(
      (o) =>
        o.type === 'sawtooth' &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 293.66) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(stab).toBe(true);

    // Hand-drum pulse: low sine at C2 (65.41 Hz).
    const drum = ctx.oscillators.some(
      (o) =>
        o.type === 'sine' &&
        !isLfo(o) &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 65.41) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(drum).toBe(true);
  });

  it('dawnport plays jaunty whistle over strumming lute', () => {
    const music = fakeMusic(false);
    music.setZone('dawnport');
    music.setEnabled(true);
    void flush();
    const ctx = sharedContext();

    // Whistle/flute: sine at G4 (392.00 Hz).
    const whistle = ctx.oscillators.some(
      (o) =>
        o.type === 'sine' &&
        !isLfo(o) &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 392.00) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(whistle).toBe(true);

    // Lute: plucked at G4 (392.00 Hz).
    const lute = ctx.oscillators.some(
      (o) =>
        (o.type === 'triangle' || o.type === 'sawtooth') &&
        Math.abs(o.frequency.valueAt(o.startedAt!) - 392.00) < 0.01 &&
        (o.startedAt ?? 0) < 0.5,
    );
    expect(lute).toBe(true);
  });

  it('keeps every scheduled note reaching the destination after zone crossfades', async () => {
    const music = fakeMusic(false);
    music.setZone('oakhaven');
    music.setEnabled(true);
    await flush();
    const ctx = sharedContext();

    // Run past the 1.4s startup crossfade so theme gain is at full volume.
    for (let i = 0; i < 16; i++) advanceAndTick(ctx, music, 0.1);
    expect(ctx.currentTime).toBeGreaterThan(1.4);

    const before = ctx.oscillators.length;
    for (let i = 0; i < 20; i++) advanceAndTick(ctx, music, 0.1);
    expect(ctx.oscillators.length).toBeGreaterThan(before);

    // Every non-LFO oscillator created after the crossfade must reach the
    // destination with a non-zero gain shortly after it starts.
    const crossfadeStart = ctx.currentTime - 2.0;
    for (const osc of ctx.oscillators) {
      if (osc.startedAt === null || isLfo(osc)) continue;
      if (osc.startedAt < crossfadeStart) continue;
      expect(maxGainToDestination(osc, ctx.destination, osc.startedAt + 0.02)).toBeGreaterThan(
        1e-4,
      );
    }
  });
});

describe('HUD wiring', () => {
  beforeEach(() => {
    installFake({ startRunning: false });
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => 0);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    AudioEngine.resetForTests();
  });

  it('does not create the audio context before a user gesture', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;

    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    // Defaults: music on. Construction must not create/resume an AudioContext.
    expect(trySharedContext()).toBeNull();
    expect((hud as unknown as { musicPlayer: MusicPlayer }).musicPlayer.isEnabled()).toBe(true);

    hud.dispose();
    root.remove();
  });

  it('starts music and plays the confirmation chord when the HUD Music toggle is used', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;

    const hud = new HudController({ root, engine, storage: createMemoryStorage() });
    const musicBtn = root.querySelector(
      'button[data-action="toggle-music"]'
    ) as HTMLButtonElement;
    expect(musicBtn).not.toBeNull();

    // Music starts ON by default; reproduce the reported Off/On toggle.
    musicBtn.click();
    await flush();
    musicBtn.click();
    await flush();

    const ctx = sharedContext();
    expect(ctx.state).toBe('running');
    expect(chordOscillators(ctx)).toHaveLength(4);
    expect((hud as unknown as { musicPlayer: MusicPlayer }).musicPlayer.isEnabled()).toBe(true);
    expect(musicBtn.textContent?.trim()).toBe('Music On');

    hud.dispose();
    root.remove();
  });

  it('syncMusicZone picks up the current engine position every frame', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });
    const music = (hud as unknown as { musicPlayer: MusicPlayer }).musicPlayer;

    hud.syncMusicZone();
    expect(music.currentZoneName()).toBe('oakhaven');

    engine.state.playerX = 120;
    engine.state.playerZ = 5;
    hud.syncMusicZone();
    expect(music.currentZoneName()).toBe('dawnport');

    engine.state.playerX = -50;
    engine.state.playerZ = -40;
    hud.syncMusicZone();
    expect(music.currentZoneName()).toBe('wilderness');

    hud.dispose();
    root.remove();
  });
});