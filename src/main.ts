import './ui/styles.css';
import { GameEngine } from './engine/game';
import { createMemoryStorage, loadGame } from './engine/persistence';
import { StorageLike } from './engine/types';
import { lockLandscapeOrientation, watchOrientation } from './platform/orientation';
import { SceneShell } from './renderer/SceneShell';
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

  const storage = resolveBrowserStorage();
  const loaded = loadGame(storage);
  const engine = new GameEngine(loaded.state);

  let sceneShell: SceneShell | null = null;
  const hud = new HudController({
    root,
    engine,
    storage,
    stageMount: (stageEl) => {
      sceneShell = new SceneShell(stageEl);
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
