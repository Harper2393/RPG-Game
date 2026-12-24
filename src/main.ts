import './ui/styles.css';
import { soundEffects } from './audio/SoundEffects';
import { GameEngine } from './engine/game';
import { createMemoryStorage, loadGame } from './engine/persistence';
import { StorageLike } from './engine/types';
import { lockLandscapeOrientation, watchOrientation } from './platform/orientation';
import { SceneInteraction, SceneShell } from './renderer/SceneShell';
import { HudController } from './ui/HudController';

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

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) return;

  void lockLandscapeOrientation();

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
        engine.startCombat(interaction.id ?? 'goblin_fighter');
        break;
      case 'cooking':
        engine.startCooking(interaction.id ?? 'cook_shrimp');
        break;
      case 'smithing':
        engine.startSmithing(interaction.id ?? 'smith_bronze_bar');
        break;
      case 'crafting':
        if (interaction.id) {
          engine.startCrafting(interaction.id);
        }
        break;
      case 'npc':
        if (interaction.id === 'greta') {
          hud.openTownShop('shop_general');
        } else if (interaction.id) {
          hud.openNpcDialogue(interaction.id);
        }
        break;
      case 'move':
        break;
    }
  };

  const hud = new HudController({
    root,
    engine,
    storage,
    stageMount: (stageEl) => {
      sceneShell = new SceneShell(stageEl, handleInteraction);
      sceneShell.syncState(engine.state);
    },
    onStateSync: (state) => {
      sceneShell?.syncState(state);
    }
  });

  if (loaded.recoveredFromError) {
    hud.handleSave(true);
  }

  const unwatchOrientation = watchOrientation((_isPortrait, width, height) => {
    hud.updateViewportOrientation(width, height);
    sceneShell?.resize();
  });

  let rafId = 0;
  let lastTime = performance.now();
  const frame = (now: number) => {
    const deltaMs = now - lastTime;
    lastTime = now;
    engine.advanceTime(deltaMs);
    sceneShell?.render(deltaMs);
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    unwatchOrientation();
    hud.handleSave(true);
    hud.dispose();
    sceneShell?.dispose();
  });
}

bootstrap();
