// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { HudController } from '../src/ui/HudController';

const huds: HudController[] = [];
const roots: HTMLElement[] = [];

function setup() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  const hud = new HudController({ root, engine, storage: createMemoryStorage() });
  // Open the Settings tab so the Report Bug button is rendered.
  (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
  huds.push(hud);
  roots.push(root);
  return { root, engine, hud };
}

function openBugReport(root: HTMLElement): HTMLElement {
  const button = root.querySelector('button[data-action="report-bug"]') as HTMLButtonElement;
  expect(button).not.toBeNull();
  button.click();
  const modal = root.querySelector('[data-role="bug-modal"]') as HTMLElement | null;
  expect(modal).not.toBeNull();
  return modal!;
}

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state
  });
}

afterEach(() => {
  for (const hud of huds) hud.dispose();
  huds.length = 0;
  for (const root of roots) root.remove();
  roots.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('Report Bug modal dismissal', () => {
  it('renders a clearly visible red Close button in the top-right and closes the modal when tapped', () => {
    const { root } = setup();
    const modal = openBugReport(root);

    const close = modal.querySelector('button.bug-modal-close') as HTMLButtonElement | null;
    expect(close).not.toBeNull();
    expect(close!.dataset.action).toBe('close-bug-report');
    expect(close!.getAttribute('aria-label')).toBe('Close Report Bug');
    expect(close!.textContent).toBe('Close');
    // Uniform red danger styling, matching the Settings drawer Reset button.
    expect(close!.classList.contains('btn-util')).toBe(true);
    expect(close!.classList.contains('btn-danger')).toBe(true);

    close!.click();
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();
  });

  it('closes when the darkened backdrop is tapped but not when tapping inside the modal', () => {
    const { root } = setup();
    const modal = openBugReport(root);

    // Tapping the card/text area must not dismiss the form.
    const card = modal.querySelector('[data-role="bug-card"]') as HTMLElement;
    card.click();
    expect(root.querySelector('[data-role="bug-modal"]')).not.toBeNull();

    // Tapping the darkened backdrop outside the card dismisses it.
    modal.click();
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();
  });

  it('closes immediately when the issue is submitted via Open GitHub Issue', () => {
    const { root } = setup();
    const modal = openBugReport(root);
    const desc = modal.querySelector('[data-role="bug-desc"]') as HTMLTextAreaElement;
    desc.value = 'fell through floor near Dawnport';

    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);

    (modal.querySelector('button[data-action="report-bug-github"]') as HTMLButtonElement).click();

    expect(openSpy).toHaveBeenCalledTimes(1);
    const url = openSpy.mock.calls[0][0] as string;
    expect(url.startsWith('https://github.com/Harper2393/RPG-Game/issues/new?')).toBe(true);
    expect(url).toContain(encodeURIComponent('fell through floor near Dawnport'));
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();
  });

  it('closes when returning to the game via window focus or visibilitychange', () => {
    const { root } = setup();
    openBugReport(root);

    // Hidden tab: visibilitychange alone should not close the form.
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(root.querySelector('[data-role="bug-modal"]')).not.toBeNull();

    // Returning to the visible tab closes it.
    setVisibility('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();

    // Reopening, then focus returns from the GitHub tab.
    openBugReport(root);
    window.dispatchEvent(new Event('focus'));
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();
  });

  it('stays closed after returning from GitHub following commit/push/PR, and reopens cleanly', () => {
    const { root } = setup();
    const modal = openBugReport(root);
    const desc = modal.querySelector('[data-role="bug-desc"]') as HTMLTextAreaElement;
    desc.value = 'stairs clip through the bridge';

    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    (modal.querySelector('button[data-action="report-bug-github"]') as HTMLButtonElement).click();
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();

    // Simulate committing, pushing, and opening a PR in the external browser,
    // then returning focus/visibility to the game window.
    window.dispatchEvent(new Event('focus'));
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    setVisibility('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(root.querySelector('[data-role="bug-modal"]')).toBeNull();

    // Reopening must start a fresh form rather than restoring stale state.
    const reopened = openBugReport(root);
    const reopenedDesc = reopened.querySelector('[data-role="bug-desc"]') as HTMLTextAreaElement;
    expect(reopenedDesc.value).toBe('');
    expect(reopened.querySelector('button.bug-modal-close')).not.toBeNull();
  });
});