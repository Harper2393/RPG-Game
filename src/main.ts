import './ui/styles.css';
import { soundEffects } from './audio/SoundEffects';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  SMITHING_RECIPES_DATA
} from './data/skillsData';
import { findBestTool } from './engine/equipment';
import { GameEngine } from './engine/game';
import { countItem, hasItems } from './engine/items';
import { createMemoryStorage, loadGame, resolvePlayerSpawn, saveGame } from './engine/persistence';
import { GameState, StorageLike } from './engine/types';
import { lockLandscapeOrientation, watchOrientation } from './platform/orientation';
import {
  ACTOR_RADIUS,
  CameraFocusMode,
  DEFAULT_CAMERA_DISTANCE,
  SceneInteraction,
  SceneShell
} from './renderer/SceneShell';
import { HudController } from './ui/HudController';

declare global {
  interface Window {
    __ELDORIA_DEBUG__?: {
      getTargets: () => ReturnType<SceneShell['getInteractiveScreenTargets']>;
      getCameraState: () => ReturnType<SceneShell['getCameraState']>;
      getActiveTask: () => GameState['activeTask'];
      getEventsCount: () => number;
      getLocation: () => string;
      getGroundLoot: () => GameState['groundLoot'];
      isDrawerOpen: () => boolean;
      getTargetState: () => ReturnType<SceneShell['getTargetState']> | undefined;
      setZoom: (d: number, immediate?: boolean) => void;
      pinchZoom: (scale: number) => void;
      setFocusMode: (mode: CameraFocusMode, npcId?: string, immediate?: boolean) => void;
      getAppearance: () => GameState['appearance'];
      getStarterClass: () => GameState['starterClass'];
      isCharacterCreated: () => boolean;
      getState: () => GameState;
      getMonsters: () => ReturnType<SceneShell['getMonsters']>;
      getMonsterInstance: (spawnId: string) => ReturnType<SceneShell['getMonsterInstance']>;
      isContextMenuOpen: () => boolean;
      moveToPosition: (x: number, z: number) => void;
      setPlayerPosition: (x: number, z: number) => void;
      getPlayerEquipmentVisual: () => ReturnType<SceneShell['getPlayerEquipmentVisual']> | undefined;
    };
  }
}

function resolveBrowserStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probeKey = '__eldoria_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return window.localStorage;
    }
  } catch {
    // Fall back to in-memory storage if localStorage is blocked.
  }
  return createMemoryStorage();
}

function pickBestCookingRecipe(state: GameState, fallbackId: string): string {
  const level = state.skills.cooking.level;
  const available = COOKING_RECIPES_DATA.filter(
    (r) => level >= r.levelReq && countItem(state.inventory, r.rawItemId) > 0
  );
  if (available.length > 0) {
    return available[available.length - 1].id;
  }
  return fallbackId;
}

function pickBestSmithingRecipe(state: GameState, fallbackId: string): string {
  const level = state.skills.smithing.level;
  const available = SMITHING_RECIPES_DATA.filter(
    (r) => level >= r.levelReq && hasItems(state.inventory, r.ingredients)
  );
  if (available.length > 0) {
    return available[available.length - 1].id;
  }
  return fallbackId;
}

function pickBestCraftingRecipe(state: GameState, fallbackId: string): string {
  const level = state.skills.crafting.level;
  const available = CRAFTING_RECIPES_DATA.filter(
    (r) =>
      level >= r.levelReq &&
      (!r.requiredTool || findBestTool(state, r.requiredTool) !== null) &&
      hasItems(state.inventory, r.ingredients)
  );
  if (available.length > 0) {
    return available[available.length - 1].id;
  }
  return fallbackId;
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) return;

  if (typeof document !== 'undefined' && !document.querySelector('link[rel="icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.href =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#251f1a"/><path d="M16 4l10 4v9c0 6-4.5 9.8-10 11-5.5-1.2-10-5-10-11V8l10-4z" fill="#c99a49" stroke="#fde047" stroke-width="1.5"/></svg>'
      );
    document.head.appendChild(icon);
  }

  void lockLandscapeOrientation();

  // Prevent native mobile text-selection/callout outside hero-name inputs
  const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  };
  root.addEventListener('selectstart', (e) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });
  root.addEventListener('contextmenu', (e) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });

  // Unlock procedural audio on first interaction
  window.addEventListener('pointerdown', () => soundEffects.unlock(), { once: true, passive: true });
  window.addEventListener('touchstart', () => soundEffects.unlock(), { once: true, passive: true });

  const storage = resolveBrowserStorage();
  const loaded = loadGame(storage);
  const engine = new GameEngine(loaded.state);

  let sceneShell: SceneShell | null = null;

  const handleInteraction = (interaction: SceneInteraction) => {
    switch (interaction.type) {
      case 'gathering':
        if (interaction.id) {
          engine.startGathering(interaction.id);
        }
        break;
      case 'combat':
        engine.startCombat(interaction.id ?? 'field_rat', interaction.spawnId);
        break;
      case 'loot':
        if (interaction.lootId !== undefined) {
          engine.pickupLoot(interaction.lootId);
        }
        break;
      case 'cooking': {
        hud?.openStationModal('cooking');
        const recipeId = pickBestCookingRecipe(engine.state, interaction.id ?? 'cook_shrimp');
        engine.startCooking(recipeId);
        break;
      }
      case 'smithing': {
        hud?.openStationModal('smithing');
        const recipeId = pickBestSmithingRecipe(engine.state, interaction.id ?? 'smelt_bronze_bar');
        engine.startSmithing(recipeId);
        break;
      }
      case 'crafting': {
        hud?.openStationModal('crafting');
        const recipeId = pickBestCraftingRecipe(engine.state, interaction.id ?? 'craft_arrow_shafts');
        engine.startCrafting(recipeId);
        break;
      }
      case 'shop':
        hud?.openTownShop(interaction.id ?? 'oakhaven_general');
        break;
      case 'bank':
        hud?.openBank();
        break;
      case 'npc':
        if (interaction.id) {
          hud?.openNpcDialogue(interaction.id);
        }
        break;
      case 'move':
        if (engine.state.activeTask.kind !== 'idle') {
          engine.stopTask();
        }
        break;
    }
  };

  let hud: HudController | undefined;
  hud = new HudController({
    root,
    engine,
    storage,
    initialZoomDistance: DEFAULT_CAMERA_DISTANCE,
    stageMount: (stageEl) => {
      sceneShell = new SceneShell(stageEl, handleInteraction, {
        onHoverChange: (label) => hud?.setStageHint(label),
        onZoomChange: (dist) => hud?.syncZoomDistance(dist),
        onEnemyPursuitChange: (spawnId, enemyId, aggroed, inAttackRange) => {
          engine.setEnemyPursuitState(spawnId, enemyId, aggroed, inAttackRange);
        },
        onEnemyLeash: (spawnId) => {
          engine.dropEnemyAggro(spawnId);
        }
      });
      sceneShell.syncState(engine.state);
    },
    onStateSync: (state) => {
      sceneShell?.syncState(state);
    },
    onRunToggle: (enabled) => {
      sceneShell?.setRunEnabled(enabled);
    },
    onZoomChange: (dist) => {
      sceneShell?.setZoomDistance(dist, false);
    },
    onCameraFocusChange: (mode, npcId, immediate) => {
      sceneShell?.setCameraFocusMode(mode, npcId, immediate);
    }
  });

  if (!engine.state.characterCreated) {
    (sceneShell as SceneShell | null)?.setCameraFocusMode('character_creation', undefined, true);
  }

  // Restore the persisted player position and facing rotation. Snap the camera
  // to the player at the saved spot; fall back to the default starter spawn when
  // no position was saved, values are invalid, or WorldCollision blocks the spot.
  const collision = sceneShell!.getWorldCollision();
  const spawn = resolvePlayerSpawn(engine.state, (x: number, z: number) =>
    collision.isPointWalkable(x, z, ACTOR_RADIUS)
  );
  engine.state.playerX = spawn.x;
  engine.state.playerY = spawn.y;
  engine.state.playerZ = spawn.z;
  engine.state.playerRotY = spawn.rotY;
  sceneShell!.setPlayerPosition(spawn.x, spawn.z, spawn.rotY);
  // setPlayerPosition snaps Y to the terrain surface; keep state in sync.
  engine.state.playerY = sceneShell!.getPlayerPose().y;

  window.__ELDORIA_DEBUG__ = {
    getTargets: () => sceneShell?.getInteractiveScreenTargets() ?? [],
    getCameraState: () =>
      sceneShell?.getCameraState() ?? {
        yaw: 0,
        pitch: 0,
        pitchDeg: 0,
        distance: 0,
        targetDistance: 0,
        focusMode: 'gameplay',
        lookAtY: 0,
        playerX: 0,
        playerZ: 0
      },
    getActiveTask: () => engine.state.activeTask,
    getEventsCount: () => engine.state.events.length,
    getLocation: () => engine.state.location,
    getGroundLoot: () => engine.state.groundLoot,
    isDrawerOpen: () => hud?.isDrawerOpenState() ?? false,
    getTargetState: () => sceneShell?.getTargetState(),
    setZoom: (d, immediate) => sceneShell?.setZoomDistance(d, immediate),
    pinchZoom: (scale) => sceneShell?.applyPinchScale(scale),
    setFocusMode: (mode, npcId, immediate) => sceneShell?.setCameraFocusMode(mode, npcId, immediate),
    getAppearance: () => ({ ...engine.state.appearance }),
    getStarterClass: () => engine.state.starterClass,
    isCharacterCreated: () => engine.state.characterCreated,
    getState: () => engine.state,
    getMonsters: () => sceneShell?.getMonsters() ?? [],
    getMonsterInstance: (spawnId: string) => sceneShell?.getMonsterInstance(spawnId),
    isContextMenuOpen: () => sceneShell?.isContextMenuOpen() ?? false,
    moveToPosition: (x: number, z: number) => sceneShell?.moveToPosition(x, z),
    setPlayerPosition: (x: number, z: number) => sceneShell?.setPlayerPosition(x, z),
    getPlayerEquipmentVisual: () => sceneShell?.getPlayerEquipmentVisual()
  };

  if (loaded.recoveredFromError) {
    hud?.handleSave(true);
  }

  const unwatchOrientation = watchOrientation((_isPortrait, width, height) => {
    hud?.updateViewportOrientation(width, height);
    sceneShell?.resize();
  });

  // Throttled position persistence while the player moves, plus an immediate
  // flush when the page is hidden or unloaded.
  const POSITION_PERSIST_THROTTLE_MS = 2000;
  let lastPositionPersistMs = performance.now();
  let lastPersistedPose: { x: number; y: number; z: number; rotY: number } = {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    rotY: spawn.rotY
  };

  const syncPlayerPose = (): void => {
    const pose = sceneShell?.getPlayerPose();
    if (!pose) return;
    const s = engine.state;
    s.playerX = pose.x;
    s.playerY = pose.y;
    s.playerZ = pose.z;
    s.playerRotY = pose.rotY;
  };

  const persistPositionIfMoved = (now: number): void => {
    const pose = sceneShell?.getPlayerPose();
    if (!pose) return;
    const s = engine.state;
    const moved =
      Math.abs(s.playerX - lastPersistedPose.x) > 1e-4 ||
      Math.abs(s.playerY - lastPersistedPose.y) > 1e-4 ||
      Math.abs(s.playerZ - lastPersistedPose.z) > 1e-4 ||
      Math.abs(s.playerRotY - lastPersistedPose.rotY) > 1e-4;
    if (!moved) return;
    if (now - lastPositionPersistMs < POSITION_PERSIST_THROTTLE_MS) return;
    lastPositionPersistMs = now;
    lastPersistedPose = { ...pose };
    saveGame(engine.state, storage);
  };

  let disposed = false;
  const flushSave = (): void => {
    if (disposed) return;
    disposed = true;
    try {
      cancelAnimationFrame(rafId);
      unwatchOrientation();
    } catch {}
    // Sync the latest visual pose into state, then persist immediately so a
    // close/refresh never loses the player's position. Save directly so the
    // flush does not depend on the HUD still being mounted.
    try {
      syncPlayerPose();
      saveGame(engine.state, storage);
    } catch {}
    try {
      hud?.dispose();
      sceneShell?.dispose();
    } catch {}
  };

  window.addEventListener('beforeunload', flushSave);
  window.addEventListener('pagehide', flushSave);
  window.addEventListener('unload', flushSave);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSave();
    }
  });

  let rafId = 0;
  let lastTime = performance.now();
  const frame = (now: number) => {
    const deltaMs = Math.min(100, Math.max(0, now - lastTime));
    lastTime = now;
    engine.advanceTime(deltaMs);
    sceneShell?.render(deltaMs);
    syncPlayerPose();
    persistPositionIfMoved(now);
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

bootstrap();
