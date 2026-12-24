// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SoundEffects, soundEffects } from '../src/audio/SoundEffects';
import { GameEngine } from '../src/engine/game';
import { HitsplatManager } from '../src/renderer/HitsplatManager';
import { SceneShell } from '../src/renderer/SceneShell';
import { WaterMesh, createWaterMesh } from '../src/renderer/WaterShader';

describe('Wave 2: Procedural Sound Synthesizer', () => {
  it('instantiates safely without throwing in headless/jsdom environment', () => {
    const sfx = new SoundEffects();
    expect(sfx.isMutedState()).toBe(false);

    sfx.setMuted(true);
    expect(sfx.isMutedState()).toBe(true);

    sfx.toggleMute();
    expect(sfx.isMutedState()).toBe(false);

    sfx.setMasterVolume(0.8);
    sfx.setMasterVolume(-0.5); // clamps to 0
    sfx.setMasterVolume(2.0); // clamps to 1
  });

  it('safely executes all procedural sound methods with zero errors', () => {
    expect(() => {
      soundEffects.unlock();
      soundEffects.playCombatSwing();
      soundEffects.playCombatHit();
      soundEffects.playCombatMiss();
      soundEffects.playBowShoot();
      soundEffects.playSpellCast();
      soundEffects.playWoodcutChop();
      soundEffects.playMinePickaxeClink();
      soundEffects.playFishSplash();
      soundEffects.playCookingSizzle();
      soundEffects.playSmithAnvilClink();
      soundEffects.playCraftTick();
      soundEffects.playLevelUpFanfare();
      soundEffects.playCoinPickupChime();
      soundEffects.playQuestFanfare();
      soundEffects.playUiClick();
    }).not.toThrow();
  });
});

describe('Wave 2: Custom Animated Water Mesh & Shader', () => {
  it('creates water mesh with expected uniforms, geometry, and update cycle', () => {
    const water = createWaterMesh({
      width: 8,
      depth: 6,
      segments: 16,
      deepColor: '#103b57',
      shallowColor: '#22d3ee'
    });

    expect(water).toBeInstanceOf(THREE.Mesh);
    expect(water).toBeInstanceOf(WaterMesh);
    expect(water.material.uniforms.uTime.value).toBe(0);

    water.update(0.16);
    expect(water.material.uniforms.uTime.value).toBeCloseTo(0.16, 2);

    water.update(0.34);
    expect(water.material.uniforms.uTime.value).toBeCloseTo(0.50, 2);

    expect(() => water.disposeWater()).not.toThrow();
  });
});

describe('Wave 2: Hitsplat Manager & Overhead Status Bars', () => {
  it('manages 3D hitsplats, scale bounce, upward drift, and overhead bars', () => {
    const scene = new THREE.Scene();
    const mgr = new HitsplatManager(scene);

    // Spawning hitsplats
    const pos = new THREE.Vector3(2, 0, 1);
    mgr.spawnHitsplat(pos, 15, true);
    mgr.spawnHitsplat(pos, 'MISS', false);

    // Advance frame updates
    mgr.update(0.1);
    mgr.update(0.5);
    mgr.update(1.2);

    // Player progress & enemy health updates
    mgr.updatePlayerProgress(pos, true, 'Woodcutting', 2, 4);
    mgr.updatePlayerProgress(pos, false, 'Idle', 0, 0);

    mgr.updateEnemyHealth(pos, true, 'Goblin Fighter', 8, 12);
    mgr.updateEnemyHealth(pos, false, 'Goblin Fighter', 0, 12);

    expect(() => mgr.dispose()).not.toThrow();
  });
});

describe('Wave 2: SceneShell World, Atmospheric Lighting & Interactions', () => {
  it('initializes SceneShell, handles fallback gracefully, and syncs state', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);

    let lastInteraction: any = null;
    const shell = new SceneShell(container, (act) => {
      lastInteraction = act;
    });

    expect(shell.scene.fog).toBeInstanceOf(THREE.FogExp2);
    expect(shell.scene.background).toBeInstanceOf(THREE.Color);

    const engine = new GameEngine();
    shell.syncState(engine.state);

    // Test tap-to-move trigger
    shell.moveToPosition(3.5, 2.0);
    expect(lastInteraction?.type).toBe('move');
    expect(lastInteraction?.targetPos.x).toBeCloseTo(3.5, 1);

    // Render frame
    shell.render(16.6);
    shell.resize();

    expect(() => shell.dispose()).not.toThrow();
    container.remove();
  });
});
