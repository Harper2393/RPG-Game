import './ui/styles.css';
import { soundEffects } from './audio/SoundEffects';
import { MusicPlayer } from './audio/MusicPlayer';
import { GameEngine } from './engine/game';
import { createInitialGameState } from './engine/state';
import {
  createMemoryStorage,
  deleteCharacterSlot,
  listCharacterSlots,
  loadCharacterSlot,
  MAX_CHARACTER_SLOTS,
  resolvePlayerSpawn,
  type CharacterSlotMeta
} from './engine/persistence';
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
import { handleWorldInteraction } from './ui/worldInteraction';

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

function loadAudioSettings(): { musicOn: boolean; sfxOn: boolean } {
  try {
    const raw = resolveBrowserStorage().getItem(HudController.AUDIO_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        musicOn: parsed.musicOn !== false,
        sfxOn: parsed.sfxOn !== false,
      };
    }
  } catch {
    // Fall back to defaults (audio on) if the saved settings are unreadable.
  }
  return { musicOn: true, sfxOn: true };
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSavedAt(savedAt: number): string {
  try {
    return new Date(savedAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return '';
  }
}

function nextFreeSlotId(existing: CharacterSlotMeta[]): string | undefined {
  const used = new Set(existing.map((slot) => slot.slotId));
  for (let i = 1; i <= MAX_CHARACTER_SLOTS; i++) {
    const id = String(i);
    if (!used.has(id)) return id;
  }
  return undefined;
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) return;

  // Shared music player: owns the heroic menu theme that plays on the loading
  // screen and character selection, then crossfades into the world zone theme
  // when the player enters the game. Created before any overlay so it is active
  // during both screens. Its gesture listeners unlock Web Audio on the first
  // tap/interaction anywhere on the screen.
  const musicPlayer = new MusicPlayer();
  const audioSettings = loadAudioSettings();
  if (!audioSettings.musicOn) {
    musicPlayer.setEnabled(false);
  }
  musicPlayer.setZone('menu');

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
  const { slots, migratedFromLegacy } = listCharacterSlots(storage);

  // root is non-null here; alias it so closures keep the narrowed type.
  const appRoot: HTMLElement = root;
  let characterOverlay: HTMLElement | null = null;
  let disposeCurrent: (() => void) | null = null;

  function removeCharacterOverlay(): void {
    characterOverlay?.remove();
    characterOverlay = null;
  }

  function refreshCharacterSelect(): void {
    removeCharacterOverlay();
    const updated = listCharacterSlots(storage);
    renderCharacterSelect(updated.slots, updated.migratedFromLegacy);
  }

  function enterWorld(
    initialState: GameState,
    characterSlotId?: string,
    options: { recoveredFromError?: boolean } = {}
  ): void {
    removeCharacterOverlay();
    document.getElementById('loading-screen')?.remove();

    const engine = new GameEngine(initialState);

    let sceneShell: SceneShell | null = null;
    let hud: HudController | undefined;

    const handleInteraction = (interaction: SceneInteraction) =>
      handleWorldInteraction(engine, hud, interaction);

    hud = new HudController({
      root: appRoot,
      engine,
      storage,
      musicPlayer,
      characterSlotId: characterSlotId ?? undefined,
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
      },
      onRespawn: () => {
        const pose = sceneShell?.respawnToDefaultSpawn() ?? null;
        return pose;
      },
      onSwitchCharacter: () => {
        musicPlayer.setZone('menu');
        const d = disposeCurrent;
        disposeCurrent = null;
        d?.();
        refreshCharacterSelect();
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
      isCharacterCreated: () => engine.state.characterCreated,
      getState: () => engine.state,
      getMonsters: () => sceneShell?.getMonsters() ?? [],
      getMonsterInstance: (spawnId: string) => sceneShell?.getMonsterInstance(spawnId),
      isContextMenuOpen: () => sceneShell?.isContextMenuOpen() ?? false,
      moveToPosition: (x: number, z: number) => sceneShell?.moveToPosition(x, z),
      setPlayerPosition: (x: number, z: number) => sceneShell?.setPlayerPosition(x, z),
      getPlayerEquipmentVisual: () => sceneShell?.getPlayerEquipmentVisual()
    };

    if (options.recoveredFromError) {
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
      hud?.handleSave(true);
    };

    let disposed = false;
    const flushSave = (): void => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      unwatchOrientation();
      syncPlayerPose();
      hud?.handleSave(true);
      hud?.dispose();
      sceneShell?.dispose();
    };

    disposeCurrent = flushSave;
    window.addEventListener('beforeunload', flushSave);
    window.addEventListener('pagehide', flushSave);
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
      hud?.syncMusicZone();
      hud?.syncAreaTitle();
      persistPositionIfMoved(now);
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }

  function renderCharacterSelect(slots: CharacterSlotMeta[], migratedFromLegacy: boolean): void {
    characterOverlay = document.createElement('div');
    characterOverlay.className = 'char-select-overlay';
    characterOverlay.dataset.role = 'char-select';
    characterOverlay.innerHTML = buildCharacterSelectHtml(slots, migratedFromLegacy);
    appRoot.appendChild(characterOverlay);

    characterOverlay.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement | null)?.closest('button[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      const slot = target.getAttribute('data-slot');

      switch (action) {
        case 'play-slot': {
          if (!slot) return;
          const loaded = loadCharacterSlot(storage, slot);
          if (!loaded.ok) {
            const hint = characterOverlay?.querySelector(
              '[data-role="char-select-hint"]'
            ) as HTMLElement | null;
            if (hint) {
              hint.textContent = loaded.error ?? 'Failed to load character.';
              hint.style.color = '#fca5a5';
            }
            return;
          }
          enterWorld(loaded.state, slot, { recoveredFromError: loaded.recoveredFromError });
          break;
        }
        case 'create-slot':
        case 'create-new': {
          enterWorld(createInitialGameState(), slot ?? nextFreeSlotId(slots));
          break;
        }
        case 'delete-slot': {
          if (!slot) return;
          if (
            !window.confirm(`Delete the character in Slot ${slot}? This cannot be undone.`)
          ) {
            return;
          }
          deleteCharacterSlot(storage, slot);
          refreshCharacterSelect();
          break;
        }
      }
    });
  }

  function buildCharacterSelectHtml(slots: CharacterSlotMeta[], migratedFromLegacy: boolean): string {
    const hint =
      migratedFromLegacy
        ? 'Your existing save has been migrated to Slot 1 — no progress was lost.'
        : slots.length === 0
          ? 'No saved characters yet. Create your first hero to begin.'
          : '';

    const slotCards = [...Array.from({ length: MAX_CHARACTER_SLOTS }, (_, index) => String(index + 1))]
      .map((slotId) => {
        const saved = slots.find((slot) => slot.slotId === slotId);
        if (saved) {
          return `
            <article class="char-slot-card" data-slot="${escapeHtml(slotId)}">
              <span class="slot-badge">Slot ${escapeHtml(slotId)}</span>
              <h2 class="char-name">${escapeHtml(saved.name)}</h2>
              <p class="char-location">${escapeHtml(saved.location)}</p>
              <div class="char-stats"><span>Combat Lv</span><strong>${saved.combatLevel}</strong></div>
              <div class="char-saved">Last saved ${formatSavedAt(saved.savedAt)}</div>
              <button type="button" class="btn-primary" data-action="play-slot" data-slot="${escapeHtml(slotId)}">Play</button>
              <button type="button" class="btn-delete" data-action="delete-slot" data-slot="${escapeHtml(slotId)}" aria-label="Delete ${escapeHtml(saved.name)} (Slot ${escapeHtml(slotId)})">Delete</button>
            </article>
          `;
        }
        return `
          <article class="char-slot-card empty" data-slot="${escapeHtml(slotId)}">
            <span class="slot-badge">Slot ${escapeHtml(slotId)}</span>
            <h2 class="char-name">Empty Slot</h2>
            <p class="char-location">No character saved</p>
            <button type="button" class="btn-primary" data-action="create-slot" data-slot="${escapeHtml(slotId)}">Create Character</button>
          </article>
        `;
      })
      .join('');

    const freeSlot = nextFreeSlotId(slots);
    return `
      <div class="char-select-sheet">
        <div class="char-select-header">
          <h1 class="char-select-title">Select a Hero</h1>
          <p class="char-select-subtitle">Choose your character and enter the world of Oakhaven.</p>
        </div>
        ${hint ? `<p class="char-select-hint">${escapeHtml(hint)}</p>` : ''}
        <div class="char-slots-grid" data-role="char-slots-grid">${slotCards}</div>
        <button type="button" class="btn-primary btn-block" data-action="create-new" ${
          !freeSlot ? 'disabled' : ''
        }>Create New Character</button>
      </div>
    `;
  }

  renderCharacterSelect(slots, migratedFromLegacy);

  // Rotate medieval loading tips while the overlay is visible.
  const loadingTips = [
    'Sharpening blades...',
    'Charting the roads to Dawnport...',
    'Stocking the Oakhaven Bank...',
    'Polishing the Keep\'s armor...',
    'Warming the tavern hearth...'
  ];
  const tipEl = document.getElementById('loading-tip');
  let tipIndex = 0;
  const tipTimer = window.setInterval(() => {
    tipIndex = (tipIndex + 1) % loadingTips.length;
    if (tipEl) tipEl.textContent = loadingTips[tipIndex];
  }, 1600);

  // Fade out and remove the loading overlay once initial state is ready.
  const loadingScreen = document.getElementById('loading-screen');
  if (loadingScreen) {
    window.setTimeout(() => {
      loadingScreen.classList.add('is-hidden');
      window.setTimeout(() => {
        loadingScreen.remove();
        window.clearInterval(tipTimer);
      }, 420);
    }, 250);
  }
}

bootstrap();
