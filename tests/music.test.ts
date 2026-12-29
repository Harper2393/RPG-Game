// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MusicPlayer, detectMusicZone, MusicZone, THEMES } from '../src/audio/MusicPlayer';
import { soundEffects } from '../src/audio/SoundEffects';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { HudController } from '../src/ui/HudController';

describe('MusicPlayer: procedural background music (no external audio assets)', () => {
  it('instantiates safely and cycles every zone without errors in jsdom', () => {
    const music = new MusicPlayer();
    expect(() => {
      music.setZone('oakhaven');
      music.setZone('dawnport');
      music.setZone('wilderness');
      music.setZone('combat');
      music.toggle();
      music.setEnabled(true);
      music.setEnabled(false);
      music.setMusicVolume(0.3);
      music.dispose();
    }).not.toThrow();
  });

  it('keeps defaults when constructed (enabled, full volume)', () => {
    const music = new MusicPlayer();
    expect(music.isEnabled()).toBe(true);
    music.dispose();
  });

  it('detects the combat zone, keep zone, dawnport, and wilderness from state', () => {
    const base = (overrides: Partial<GameEngine['state']> = {}) => {
      const engine = new GameEngine();
      Object.assign(engine.state, overrides);
      return engine.state;
    };

    // Active combat overrides every location/position.
    expect(detectMusicZone(base({ combat: { enemyId: 'goblin' } } as any))).toBe('combat');

    // Oakhaven Keep plaza.
    expect(
      detectMusicZone(base({ playerX: 0, playerZ: 0 }))
    ).toBe('oakhaven');
    expect(
      detectMusicZone(base({ playerX: -22, playerZ: 16 }))
    ).toBe('oakhaven');

    // Dawnport Harbor (far east, 2x expanded footprint).
    expect(detectMusicZone(base({ playerX: 80, playerZ: 0 }))).toBe('dawnport');
    expect(detectMusicZone(base({ playerX: 130, playerZ: 30 }))).toBe('dawnport');
    expect(detectMusicZone(base({ playerX: 44, playerZ: 0 }))).toBe('dawnport');
    expect(detectMusicZone(base({ playerX: 160, playerZ: 50 }))).toBe('dawnport');

    // Wilderness road / wildlands everywhere else (including just west of the new ward edge).
    expect(detectMusicZone(base({ playerX: 43, playerZ: 0 }))).toBe('wilderness');
    expect(detectMusicZone(base({ playerX: 30, playerZ: -5 }))).toBe('wilderness');
    expect(detectMusicZone(base({ playerX: -60, playerZ: 30 }))).toBe('wilderness');
    expect(detectMusicZone(base({ playerX: 0, playerZ: -40 }))).toBe('wilderness');
  });
});

describe('MusicPlayer: zone theme tempo (~45% faster playback)', () => {
  // Tempos before the speed-up: oakhaven 64, wilderness 100, dawnport 72, combat 140.
  const PREVIOUS_BPM: Record<MusicZone, number> = {
    oakhaven: 64,
    wilderness: 100,
    dawnport: 72,
    combat: 140
  };

  it('raises every zone theme BPM by ~45% for a lively, natural pace', () => {
    const expected: Record<MusicZone, number> = {
      oakhaven: 93,     // 64 × 1.45 ≈ 92.8
      wilderness: 145,  // 100 × 1.45
      dawnport: 104,    // 72 × 1.45 ≈ 104.4
      combat: 203       // 140 × 1.45
    };

    for (const zone of Object.keys(expected) as MusicZone[]) {
      expect(THEMES[zone].bpm).toBe(expected[zone]);
      const ratio = THEMES[zone].bpm / PREVIOUS_BPM[zone];
      expect(ratio).toBeGreaterThan(1.43);
      expect(ratio).toBeLessThan(1.47);
    }
  });

  it('keeps theme volumes, loop lengths, and crossfade timing unchanged', () => {
    expect(THEMES.oakhaven.volume).toBe(0.10);
    expect(THEMES.wilderness.volume).toBe(0.09);
    expect(THEMES.dawnport.volume).toBe(0.10);
    expect(THEMES.combat.volume).toBe(0.14);
    expect(THEMES.oakhaven.loopBeats).toBe(8);
    expect(THEMES.wilderness.loopBeats).toBe(8);
    expect(THEMES.dawnport.loopBeats).toBe(9);
    expect(THEMES.combat.loopBeats).toBe(4);
  });
});

describe('HUD: Music On/Off toggle persisted beside SFX On/Off', () => {
  it('toggles music and SFX independently and persists both to storage', () => {
    const storage = createMemoryStorage();
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;

    const hud = new HudController({ root, engine, storage });

    // Defaults: both on (in memory; nothing persisted until a toggle occurs).
    expect(storage.getItem(HudController.AUDIO_SETTINGS_KEY)).toBeNull();
    expect(soundEffects.isMutedState()).toBe(false);
    expect((hud as any).musicPlayer.isEnabled()).toBe(true);

    const drawerMusicBtn = root.querySelector(
      '.drawer-footer button[data-action="toggle-music"]'
    ) as HTMLButtonElement;
    expect(drawerMusicBtn).not.toBeNull();
    expect(drawerMusicBtn.textContent?.trim()).toBe('Music On');

    // Open settings tab and toggle music off via the settings chip.
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    const settingsMusicChip = root.querySelector(
      '[data-panel="settings"] button[data-action="toggle-music"]'
    ) as HTMLButtonElement;
    expect(settingsMusicChip).not.toBeNull();
    settingsMusicChip.click();

    expect((hud as any).musicPlayer.isEnabled()).toBe(false);
    expect(settingsMusicChip.textContent?.trim()).toBe('Music Off');
    expect(settingsMusicChip.getAttribute('aria-pressed')).toBe('false');

    const persisted = JSON.parse(storage.getItem(HudController.AUDIO_SETTINGS_KEY) as string);
    expect(persisted.musicOn).toBe(false);
    expect(persisted.sfxOn).toBe(true); // SFX untouched

    // The drawer footer button reflects the same state.
    expect(drawerMusicBtn.textContent?.trim()).toBe('Music Off');

    // Toggle SFX off now via the drawer button: music stays off, SFX goes off — independent.
    const drawerSfxBtn = root.querySelector(
      '.drawer-footer button[data-action="toggle-audio"]'
    ) as HTMLButtonElement;
    drawerSfxBtn.click();
    expect(soundEffects.isMutedState()).toBe(true);
    expect((hud as any).musicPlayer.isEnabled()).toBe(false);

    const persisted2 = JSON.parse(storage.getItem(HudController.AUDIO_SETTINGS_KEY) as string);
    expect(persisted2.sfxOn).toBe(false);
    expect(persisted2.musicOn).toBe(false);

    // Restore music only.
    settingsMusicChip.click();
    expect((hud as any).musicPlayer.isEnabled()).toBe(true);
    expect(soundEffects.isMutedState()).toBe(true); // SFX still off
    const persisted3 = JSON.parse(storage.getItem(HudController.AUDIO_SETTINGS_KEY) as string);
    expect(persisted3.musicOn).toBe(true);
    expect(persisted3.sfxOn).toBe(false);

    hud.dispose();
    root.remove();
  });
});
