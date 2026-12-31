// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, getAudioEngine } from '../src/audio/AudioEngine';
import { SfxEngine } from '../src/audio/SfxEngine';
import {
  FakeAudioContext,
  FakeGainNode,
  maxGainToDestination,
  resetFakeContextOptions,
  setNextFakeContextOptions,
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

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function gainValue(gain: GainNode | null, time: number): number {
  return (gain as unknown as FakeGainNode).gain.valueAt(time);
}

const sfxMethods = [
  // Combat
  'playMeleeSlash',
  'playMeleeHit',
  'playBowRelease',
  'playArrowThud',
  'playMagicCharge',
  'playElementalBurst',
  'playEnemyDefeat',
  // Skilling
  'playPickaxeClink',
  'playAxeChop',
  'playFishingSplash',
  'playAnvilClang',
  'playCookingSizzle',
  // UI / progression
  'playCoinJingle',
  'playEquipClink',
  'playEatGulp',
  'playDrinkGulp',
  'playPrayerChime',
  'playQuestProgressFanfare',
  'playLevelUpJingle',
] as const;

function callMethod(sfx: SfxEngine, method: string): void {
  (sfx as unknown as Record<string, () => void>)[method]();
}

describe('SfxEngine: standalone procedural sound effects (zero external audio assets)', () => {
  beforeEach(() => {
    installFake({ startRunning: true });
    // Deterministic scheduler: tests do not rely on rAF firing in jsdom.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => 0);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    AudioEngine.resetForTests();
  });

  it('instantiates safely with defaults (enabled, unmuted, half volume)', () => {
    const sfx = new SfxEngine();
    expect(sfx.isMutedState()).toBe(false);
    // Construction only attaches gesture listeners; the context unlocks on the
    // first gesture / unlock() call, not at construction.
    expect(sfx.isUnlocked()).toBe(false);
    sfx.dispose();
  });

  it('every sound method runs without throwing (running context)', () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    expect(() => {
      for (const method of sfxMethods) callMethod(sfx, method);
      // Celebratory level-up jingle, including milestone variants.
      sfx.playLevelUpJingle(50);
      sfx.playLevelUpJingle(99);
      sfx.playLevelUpJingle(10);
      sfx.playLevelUpJingle();
    }).not.toThrow();
    sfx.dispose();
  });

  it('every sound method runs without throwing when muted', () => {
    const sfx = new SfxEngine();
    sfx.setMuted(true);
    sfx.unlock();
    expect(() => {
      for (const method of sfxMethods) callMethod(sfx, method);
      sfx.playLevelUpJingle(99);
    }).not.toThrow();
    sfx.dispose();
  });

  it('every sound method runs without throwing into a suspended context', async () => {
    installFake({ startRunning: false, allowResume: true });
    const sfx = new SfxEngine();
    sfx.unlock();
    await flush();
    const ctx = sharedContext();
    expect(ctx.state).toBe('running');

    expect(() => {
      for (const method of sfxMethods) callMethod(sfx, method);
      sfx.playLevelUpJingle(99);
    }).not.toThrow();
    sfx.dispose();
  });

  it('each sound wires into the destination with non-zero gain', () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    const ctx = sharedContext();

    const before = ctx.oscillators.length;
    callMethod(sfx, 'playMeleeSlash');
    callMethod(sfx, 'playMeleeHit');
    callMethod(sfx, 'playCoinJingle');
    callMethod(sfx, 'playLevelUpJingle');
    expect(ctx.oscillators.length).toBeGreaterThan(before);

    // The last created oscillator must reach the destination audibly.
    const last = ctx.oscillators[ctx.oscillators.length - 1];
    expect(
      maxGainToDestination(last, ctx.destination, (last.startedAt ?? 0) + 0.01),
    ).toBeGreaterThan(0.005);
    sfx.dispose();
  });

  it('mute silences the bus and un-mute restores volume', async () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    await flush();
    const ctx = sharedContext();
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(0.5);

    sfx.setMuted(true);
    expect(sfx.isMutedState()).toBe(true);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBe(0);

    sfx.setMuted(false);
    expect(sfx.isMutedState()).toBe(false);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(0.5);
    sfx.dispose();
  });

  it('toggleMute flips state and returns the new muted state', () => {
    const sfx = new SfxEngine();
    expect(sfx.toggleMute()).toBe(true);
    expect(sfx.isMutedState()).toBe(true);
    expect(sfx.toggleMute()).toBe(false);
    expect(sfx.isMutedState()).toBe(false);
    sfx.dispose();
  });

  it('setMasterVolume clamps and updates the bus gain', async () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    await flush();
    const ctx = sharedContext();

    sfx.setMasterVolume(0.25);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(0.25);

    sfx.setMasterVolume(-1);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(0);

    sfx.setMasterVolume(2);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBeCloseTo(1);
    sfx.dispose();
  });

  it('setMasterVolume has no audible effect while muted', () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    const ctx = sharedContext();
    sfx.setMuted(true);

    sfx.setMasterVolume(0.8);
    expect(gainValue(sfx.outputBus, ctx.currentTime)).toBe(0);
    sfx.dispose();
  });

  it('resumes a suspended shared context when unlocked', async () => {
    installFake({ startRunning: false, allowResume: true });
    const sfx = new SfxEngine();
    expect(getAudioEngine()?.context).toBeNull();

    sfx.unlock();
    await flush();
    const ctx = sharedContext();
    expect(ctx.state).toBe('running');
    expect(ctx.resumeCalls).toBe(1);
    expect(sfx.isUnlocked()).toBe(true);
    sfx.dispose();
  });

  it('keeps every method safe when resume is blocked by autoplay policy', async () => {
    installFake({ startRunning: false, allowResume: false });
    const sfx = new SfxEngine();
    expect(getAudioEngine()?.context).toBeNull();

    // unlock() attempts a resume that rejects; no method may throw.
    sfx.unlock();
    expect(() => callMethod(sfx, 'playMeleeHit')).not.toThrow();
    expect(() => callMethod(sfx, 'playLevelUpJingle')).not.toThrow();
    expect(() => callMethod(sfx, 'playElementalBurst')).not.toThrow();
    sfx.dispose();
  });

  it('exposes the shared context and output bus for diagnostics', async () => {
    const sfx = new SfxEngine();
    sfx.unlock();
    await flush();
    const ctx = sharedContext();
    const engine = getAudioEngine()!;
    expect(sfx.audioContext).toBe(ctx);
    expect(sfx.outputBus).not.toBeNull();
    expect((sfx.outputBus as unknown as FakeGainNode).connections).toContain(engine.master);
    expect((engine.master as unknown as FakeGainNode).connections).toContain(ctx.destination);
    sfx.dispose();
  });
});
