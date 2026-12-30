// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SoundEffects, soundEffects } from '../src/audio/SoundEffects';
import { MusicPlayer } from '../src/audio/MusicPlayer';
import { ENEMIES_DATA } from '../src/data/enemiesData';
import { NPCS_DATA } from '../src/data/questsData';
import { SHOPS_DATA } from '../src/data/shopsData';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  GATHERING_NODES_DATA,
  SMITHING_RECIPES_DATA
} from '../src/data/skillsData';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { getEnemyDef } from '../src/data/enemiesData';
import {
  animateMonster,
  animateNpc,
  animatePlayer,
  applyPlayerAppearance,
  createArticulatedMonster,
  createArticulatedNpc,
  createArticulatedPlayer,
  syncPlayerEquipmentMeshes
} from '../src/renderer/ActorModels';
import { HitsplatManager } from '../src/renderer/HitsplatManager';
import {
  PROCEDURAL_TEX_SIZE,
  createProceduralTextures
} from '../src/renderer/ProceduralTextures';
import {
  DEFAULT_CAMERA_DISTANCE,
  DEFAULT_CAMERA_PITCH_DEG,
  HERO_CLOSEUP_DISTANCE,
  MAX_CAMERA_DISTANCE,
  MIN_CAMERA_DISTANCE,
  NPC_DIALOGUE_DISTANCE,
  SceneShell,
  getTerrainHeight,
  getWeaponRangeForStyle
} from '../src/renderer/SceneShell';
import { TWILIGHT_SUN_DIR, applyTwilightShader } from '../src/renderer/TwilightShader';
import { WaterMesh, createWaterMesh } from '../src/renderer/WaterShader';
import { HudController } from '../src/ui/HudController';

let getContextSpy: { mockRestore: () => void } | null = null;
beforeAll(() => {
  if (typeof HTMLCanvasElement !== 'undefined') {
    getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  }
});
afterAll(() => {
  getContextSpy?.mockRestore();
});

describe('Wave 2: Procedural Sound Synthesizer', () => {
  it('instantiates safely without throwing in headless/jsdom environment', () => {
    const sfx = new SoundEffects();
    expect(sfx.isMutedState()).toBe(false);
    expect(sfx.isUnlocked()).toBe(false);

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
      soundEffects.playLevelUpFanfare(10);
      soundEffects.playLevelUpFanfare(99);
      soundEffects.playCoinPickupChime();
      soundEffects.playQuestFanfare();
      soundEffects.playUiClick();

      const music = new MusicPlayer();
      music.setZone('oakhaven');
      music.setZone('dawnport');
      music.setZone('wilderness');
      music.setZone('combat');
      music.toggle();
      music.setEnabled(true);
      music.setEnabled(false);
      music.setMusicVolume(0.7);
      music.dispose();
    }).not.toThrow();
  });
});

describe('Wave 2: Custom Animated Water Mesh & Shader', () => {
  it('creates water mesh with expected uniforms including twilight & fog integration', () => {
    const water = createWaterMesh({
      width: 8,
      depth: 6,
      segments: 16,
      deepColor: '#103b57',
      shallowColor: '#22d3ee',
      twilightColor: '#4c3b78',
      fogColor: '#281e2d',
      fogDensity: 0.024
    });

    expect(water).toBeInstanceOf(THREE.Mesh);
    expect(water).toBeInstanceOf(WaterMesh);
    expect(water.material.uniforms.uTime.value).toBe(0);
    expect(water.material.uniforms.uTwilightColor).toBeDefined();
    expect(water.material.uniforms.uFogColor).toBeDefined();
    expect(water.material.uniforms.uFogDensity.value).toBeCloseTo(0.024, 4);

    water.update(0.16);
    expect(water.material.uniforms.uTime.value).toBeCloseTo(0.16, 2);

    water.update(0.34);
    expect(water.material.uniforms.uTime.value).toBeCloseTo(0.50, 2);

    expect(() => water.disposeWater()).not.toThrow();
  });
});

describe('Wave 2: Hitsplat Manager & Overhead Status Bars', () => {
  it('manages 3D hitsplats, status splats, scale bounce, upward drift, and overhead bars', () => {
    const scene = new THREE.Scene();
    const mgr = new HitsplatManager(scene);

    const pos = new THREE.Vector3(2, 0, 1);
    mgr.spawnHitsplat(pos, 15, true);
    mgr.spawnHitsplat(pos, 'MISS', false);

    // Status splats for all four tones
    expect(() => {
      mgr.spawnStatusSplat(pos, '+25 XP', 'xp');
      mgr.spawnStatusSplat(pos, 'LEVEL UP!', 'level');
      mgr.spawnStatusSplat(pos, '+3 HP', 'heal');
      mgr.spawnStatusSplat(pos, '+12 Coins', 'loot');
    }).not.toThrow();

    // Advance frame updates
    mgr.update(0.1);
    mgr.update(0.5);
    mgr.update(1.2);

    // Player progress & enemy health updates
    mgr.updatePlayerProgress(pos, true, 'Woodcutting', 2, 4);
    mgr.updatePlayerProgress(pos, false, 'Idle', 0, 0);

    mgr.updateEnemyHealth(pos, true, 'Field Rat', 5, 8);
    mgr.updateEnemyHealth(pos, false, 'Field Rat', 0, 8);

    expect(() => mgr.dispose()).not.toThrow();
  });
});

describe('Wave 2: Sculpted Terrain & SceneShell Contracts', () => {
  it('produces sunken pond basin, level central plaza, and elevated outer crags', () => {
    expect(getTerrainHeight(-13.2, 7.6)).toBeLessThan(-0.15);
    expect(Math.abs(getTerrainHeight(0, 0))).toBeLessThan(0.1);
    // Outer crags rise just beyond the expanded 340x340 world edge (170),
    // where the horizon ridge ring peaks.
    expect(getTerrainHeight(-175, 0)).toBeGreaterThan(1.0);
    expect(getTerrainHeight(0, -175)).toBeGreaterThan(1.0);
  });

  it('initializes SceneShell, exposes valid catalog IDs, handles fallback, and syncs state', () => {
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

    // Validate 100% of registered interactive object IDs against src/data/*.ts
    const gatheringIds = new Set(GATHERING_NODES_DATA.map((n) => n.id));
    const cookingIds = new Set(COOKING_RECIPES_DATA.map((r) => r.id));
    const smithingIds = new Set(SMITHING_RECIPES_DATA.map((r) => r.id));
    const craftingIds = new Set(CRAFTING_RECIPES_DATA.map((r) => r.id));
    const enemyIds = new Set(ENEMIES_DATA.map((e) => e.id));
    const npcIds = new Set(NPCS_DATA.map((n) => n.id));
    const shopIds = new Set(SHOPS_DATA.map((s) => s.id));

    const catalog = shell.getInteractiveCatalog();
    expect(catalog.length).toBeGreaterThan(10);

    for (const item of catalog) {
      if (item.type === 'gathering') {
        expect(gatheringIds.has(item.id ?? ''), `Invalid gathering id: ${item.id}`).toBe(true);
      } else if (item.type === 'cooking') {
        expect(cookingIds.has(item.id ?? ''), `Invalid cooking id: ${item.id}`).toBe(true);
      } else if (item.type === 'smithing') {
        expect(smithingIds.has(item.id ?? ''), `Invalid smithing id: ${item.id}`).toBe(true);
      } else if (item.type === 'crafting') {
        expect(craftingIds.has(item.id ?? ''), `Invalid crafting id: ${item.id}`).toBe(true);
      } else if (item.type === 'combat') {
        expect(enemyIds.has(item.id ?? ''), `Invalid combat id: ${item.id}`).toBe(true);
      } else if (item.type === 'npc') {
        expect(npcIds.has(item.id ?? ''), `Invalid npc id: ${item.id}`).toBe(true);
      } else if (item.type === 'shop') {
        expect(shopIds.has(item.id ?? ''), `Invalid shop id: ${item.id}`).toBe(true);
      }
    }

    const engine = new GameEngine();
    shell.syncState(engine.state);

    // Test tap-to-move trigger
    shell.moveToPosition(3.5, 2.0);
    expect(lastInteraction?.type).toBe('move');
    expect(lastInteraction?.targetPos.x).toBeCloseTo(3.5, 1);

    // Test read-only helpers
    const camState = shell.getCameraState();
    expect(Number.isFinite(camState.yaw)).toBe(true);
    const targets = shell.getInteractiveScreenTargets();
    expect(targets.length).toBeGreaterThan(10);

    // Render frame & resize
    shell.render(16.6);
    shell.resize();

    // Verify roaming monsters exist in catalog
    const combatIds = new Set(catalog.filter((c) => c.type === 'combat').map((c) => c.id));
    for (const reqId of ['field_rat', 'goblin_raider', 'dire_wolf', 'skeleton_archer', 'dark_cultist']) {
      expect(combatIds.has(reqId)).toBe(true);
    }

    // Verify weapon range calculation and target state
    expect(getWeaponRangeForStyle('accurate')).toBeCloseTo(1.55, 2);
    expect(getWeaponRangeForStyle('ranged_accurate')).toBeCloseTo(7.2, 2);
    expect(getWeaponRangeForStyle('longrange')).toBeCloseTo(8.4, 2);
    expect(getWeaponRangeForStyle('magic_autocast')).toBeCloseTo(8.4, 2);

    engine.startCombat('field_rat');
    shell.syncState(engine.state);
    expect(shell.getTargetState().enemyId).toBe('field_rat');
    expect(shell.getTargetState().targetRingVisible).toBe(true);

    // Verify 3D ground loot drop spawning & removal
    engine.state.groundLoot.push({ id: 99, itemId: 'coins', quantity: 25, enemyId: 'field_rat', spawnedAtTick: 1 });
    shell.syncState(engine.state);
    expect(shell.getGroundLootTargets().length).toBe(1);
    engine.state.groundLoot = [];
    shell.syncState(engine.state);
    expect(shell.getGroundLootTargets().length).toBe(0);

    expect(() => shell.dispose()).not.toThrow();
    container.remove();
  });

  it('degrades ProceduralTextures cleanly with null 2D canvas and builds sculpted articulated rigs', () => {
    expect(PROCEDURAL_TEX_SIZE).toBe(1024);
    expect(MIN_CAMERA_DISTANCE).toBe(2.2);
    expect(MAX_CAMERA_DISTANCE).toBe(14.0);
    expect(TWILIGHT_SUN_DIR.length()).toBeCloseTo(1, 4);

    const textures = createProceduralTextures();
    expect(textures.available).toBe(false);
    expect(textures.get('cobble').map).toBeNull();
    expect(textures.get('cobble').normalMap).toBeNull();
    expect(textures.get('runes').map).toBeNull();
    expect(textures.get('runes').normalMap).toBeNull();
    expect(textures.get('fabric').map).toBeNull();
    expect(textures.get('fabric').normalMap).toBeNull();
    expect(textures.getWaterNormal()).toBeNull();
    expect(textures.getFoliage('oak')).toBeNull();
    expect(textures.getFoliage('pine')).toBeNull();
    expect(textures.getFoliage('willow')).toBeNull();
    expect(textures.getFoliage('yew')).toBeNull();

    // Verify TwilightShader guards null/incomplete shaders cleanly
    const testMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    applyTwilightShader(testMat, { rimStrength: 0.5, shadowStrength: 0.4, celSpecular: 0.24 });
    expect(() => testMat.onBeforeCompile(null as any, null as any)).not.toThrow();
    expect(() =>
      testMat.onBeforeCompile({ uniforms: {}, vertexShader: '', fragmentShader: '' } as any, null as any)
    ).not.toThrow();
    testMat.dispose();

    const playerRig = createArticulatedPlayer(textures);
    let vertexTotal = 0;
    playerRig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry.attributes.position) {
        vertexTotal += obj.geometry.attributes.position.count;
      }
    });
    expect(vertexTotal).toBeGreaterThan(1500);

    // Default appearance uses hair/swept; verify switching all 4 hairstyles + color tinting
    expect(playerRig.hairGroup.visible).toBe(true);
    expect(playerRig.hairStyles.swept.visible).toBe(true);
    for (const style of ['swept', 'short', 'long', 'ponytail'] as const) {
      applyPlayerAppearance(playerRig, {
        headgear: 'hair',
        hairStyle: style,
        hairColor: '#d4a24c',
        tunicColor: '#244c8a',
        capeColor: '#26452c',
        skinColor: '#c99b72',
        gender: 'male'
      });
      expect(playerRig.hairStyles[style].visible).toBe(true);
      expect(playerRig.hairMat.color.getHexString()).toBe('d4a24c');
      expect(playerRig.skinMat.color.getHexString()).toBe('c99b72');
      expect(playerRig.tunicMat.color.getHexString()).toBe('244c8a');
      expect(playerRig.capeMat.color.getHexString()).toBe('26452c');
      for (const other of ['swept', 'short', 'long', 'ponytail'] as const) {
        if (other !== style) expect(playerRig.hairStyles[other].visible).toBe(false);
      }
    }

    applyPlayerAppearance(playerRig, {
      headgear: 'helm',
      hairStyle: 'swept',
      hairColor: '#6b4423',
      tunicColor: '#2d5a36',
      capeColor: '#7c1d26',
      skinColor: '#e2c2a3',
      gender: 'male'
    });
    expect(playerRig.hoodGroup.visible).toBe(false);
    expect(playerRig.helmGroup.visible).toBe(true);
    expect(playerRig.hairGroup.visible).toBe(false);

    const emptyEq = {
      head: null,
      cape: null,
      body: null,
      legs: null,
      weapon: { itemId: 'oak_shortbow', quantity: 1 },
      shield: null,
      ammo: null,
      ring: null
    };
    syncPlayerEquipmentMeshes(playerRig, emptyEq);
    expect(() =>
      animatePlayer(playerRig, {
        dt: 0.016,
        time: 1.0,
        isWalking: true,
        walkPhase: 2.0,
        combatStyle: 'ranged_accurate',
        attackPulse: 0.5,
        gatherPulse: 0
      })
    ).not.toThrow();
    expect(playerRig.bowGroup.visible).toBe(true);
    expect(playerRig.swordGroup.visible).toBe(false);

    const npcRig = createArticulatedNpc({ id: 'aldric', name: 'Aldric', robe: '#1d4ed8', trim: '#eab308' }, textures);
    expect(() => animateNpc(npcRig, 1.5)).not.toThrow();

    const ratDef = getEnemyDef('field_rat')!;
    const ratRig = createArticulatedMonster('field_rat', ratDef, textures);
    expect(() =>
      animateMonster(ratRig, { time: 2.0, isMoving: true, movePhase: 3.1, attackPulse: 0.4, isDead: false })
    ).not.toThrow();

    expect(() => textures.dispose()).not.toThrow();
  });

  it('enforces zoom bounds, pitch leveling, lookAtY rising, pinch scale, and focus modes', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);

    expect(HERO_CLOSEUP_DISTANCE).toBe(2.6);
    expect(DEFAULT_CAMERA_PITCH_DEG).toBe(28);

    // Default cinematic 28° gameplay angle
    const defCam = shell.getCameraState();
    expect(defCam.distance).toBeCloseTo(DEFAULT_CAMERA_DISTANCE, 3);
    expect(defCam.pitchDeg).toBeCloseTo(28, 1);

    // Wide max clamp keeps ~28° pitch
    shell.setZoomDistance(99, true);
    const wide = shell.getCameraState();
    expect(wide.distance).toBeCloseTo(MAX_CAMERA_DISTANCE, 4);
    expect(wide.targetDistance).toBeCloseTo(MAX_CAMERA_DISTANCE, 4);
    expect(wide.pitchDeg).toBeCloseTo(28, 1);

    // Close min clamp with pitch leveling & raised lookAtY on hero
    shell.setZoomDistance(0.5, true);
    const close = shell.getCameraState();
    expect(close.distance).toBeCloseTo(MIN_CAMERA_DISTANCE, 4);
    expect(close.pitch).toBeLessThan(wide.pitch);
    expect(close.pitchDeg).toBeLessThan(20);
    expect(close.lookAtY).toBeGreaterThan(1.3);

    // Pinch zoom out & focus modes
    shell.setZoomDistance(8.0, true);
    shell.applyPinchScale(2.0);
    expect(shell.getCameraState().targetDistance).toBeCloseTo(4.0, 3);

    shell.setCameraFocusMode('character_creation');
    expect(shell.getCameraState().focusMode).toBe('character_creation');
    expect(shell.getCameraState().targetDistance).toBeCloseTo(HERO_CLOSEUP_DISTANCE, 3);

    shell.setCameraFocusMode('npc_dialogue', 'elara');
    expect(shell.getCameraState().focusMode).toBe('npc_dialogue');
    expect(shell.getCameraState().targetDistance).toBeCloseTo(NPC_DIALOGUE_DISTANCE, 3);

    shell.setCameraFocusMode('gameplay');
    expect(shell.getCameraState().focusMode).toBe('gameplay');
    expect(shell.getCameraState().targetDistance).toBeCloseTo(4.0, 3);

    shell.dispose();
    container.remove();
  });
});

describe('Wave 2: HUD Audio Mute Toggle', () => {
  it('toggles soundEffects mute state and updates button label and aria-pressed', () => {
    soundEffects.setMuted(false);
    const root = document.createElement('div');
    document.body.appendChild(root);
    const hud = new HudController({
      root,
      engine: new GameEngine(),
      storage: createMemoryStorage()
    });

    const btn = root.querySelector('button[data-action="toggle-audio"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    expect(btn.textContent?.trim()).toBe('SFX On');
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    btn.click();
    expect(soundEffects.isMutedState()).toBe(true);
    expect(btn.textContent?.trim()).toBe('Muted');
    expect(btn.getAttribute('aria-pressed')).toBe('true');

    btn.click();
    expect(soundEffects.isMutedState()).toBe(false);
    expect(btn.textContent?.trim()).toBe('SFX On');
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    hud.dispose();
    root.remove();
  });
});
