import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';

export interface OrientationLockResult {
  locked: boolean;
  method: 'capacitor' | 'web' | 'none';
}

export function isPortraitViewport(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  return height > width;
}

/**
 * Attempts to lock screen orientation to landscape on Capacitor native platforms
 * with a safe fallback to the web Screen Orientation API. Never throws in
 * desktop, mobile Safari, or headless browsers.
 */
export async function lockLandscapeOrientation(): Promise<OrientationLockResult> {
  try {
    if (typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform()) {
      await ScreenOrientation.lock({ orientation: 'landscape' });
      return { locked: true, method: 'capacitor' };
    }
  } catch {
    // Fall through to web fallback.
  }

  try {
    const orientation =
      typeof screen !== 'undefined'
        ? (screen.orientation as { lock?: (type: string) => Promise<void> } | undefined)
        : undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return { locked: true, method: 'web' };
    }
  } catch {
    // Desktop and headless browsers commonly reject orientation lock without fullscreen.
  }

  return { locked: false, method: 'none' };
}

export function watchOrientation(
  onChange: (isPortrait: boolean, width: number, height: number) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const notify = () => {
    onChange(isPortraitViewport(window.innerWidth, window.innerHeight), window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', notify);
  notify();
  return () => {
    window.removeEventListener('resize', notify);
    window.removeEventListener('orientationchange', notify);
  };
}
