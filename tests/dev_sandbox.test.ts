// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { countItem } from '../src/engine/items';
import { XP_TABLE } from '../src/engine/xp';
import { DEV_MODE_STORAGE_KEY } from '../src/engine/devSandbox';
import { HudController } from '../src/ui/HudController';

interface SandboxRig {
  root: HTMLDivElement;
  engine: GameEngine;
  hud: HudController;
  teleports: Array<{ x: number; y: number; z: number; rotY: number }>;
}

const roots: HTMLDivElement[] = [];
const huds: HudController[] = [];

function setup(url: string, options: { resetStorage?: boolean } = {}): SandboxRig {
  window.history.replaceState(null, '', url);
  if (options.resetStorage !== false) window.localStorage.clear();
  const root = document.createElement('div');
  document.body.appendChild(root);
  roots.push(root);
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  const teleports: SandboxRig['teleports'] = [];
  const hud = new HudController({
    root,
    engine,
    storage: createMemoryStorage(),
    onTeleport: (pose) => teleports.push(pose)
  });
  huds.push(hud);
  return { root, engine, hud, teleports };
}

function openSettings(root: HTMLElement): void {
  (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
}

function openSandbox(root: HTMLElement): void {
  openSettings(root);
  const btn = root.querySelector('button[data-action="open-tester-sandbox"]') as HTMLButtonElement;
  expect(btn).not.toBeNull();
  btn.click();
}

function sandboxInput(root: HTMLElement): HTMLInputElement {
  return root.querySelector('[data-role="sandbox-search"]') as HTMLInputElement;
}

function searchItems(root: HTMLElement, query: string): void {
  const input = sandboxInput(root);
  input.value = query;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function itemCard(root: HTMLElement, itemId: string): HTMLButtonElement {
  return root.querySelector(
    `button[data-action="sandbox-spawn-item"][data-id="${itemId}"]`
  ) as HTMLButtonElement;
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  for (const hud of huds) hud.dispose();
  huds.length = 0;
  for (const root of roots) root.remove();
  roots.length = 0;
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Tester Sandbox dev unlock', () => {
  it('stays locked without the exact dev token and hides all sandbox controls', () => {
    const { root, hud } = setup('/?dev=wrong-token');
    openSettings(root);
    expect(root.querySelector('button[data-action="open-tester-sandbox"]')).toBeNull();
    expect(root.querySelector('button[data-action="lock-dev-mode"]')).toBeNull();
    expect(window.localStorage.getItem(DEV_MODE_STORAGE_KEY)).toBeNull();
    hud.dispose();
  });

  it('unlocks only with ?dev=eldoria2393, persists to localStorage, and shows the DEBUG buttons', () => {
    const { root } = setup('/?dev=eldoria2393');
    expect(window.localStorage.getItem(DEV_MODE_STORAGE_KEY)).toBe('1');
    openSettings(root);
    const sandboxBtn = root.querySelector(
      'button[data-action="open-tester-sandbox"]'
    ) as HTMLButtonElement;
    const lockBtn = root.querySelector('button[data-action="lock-dev-mode"]') as HTMLButtonElement;
    expect(sandboxBtn).not.toBeNull();
    expect(sandboxBtn.textContent).toContain('Tester Sandbox');
    expect(lockBtn).not.toBeNull();
    expect(lockBtn.textContent).toContain('Lock Dev Mode');
  });

  it('stays unlocked after a reload-style re-init once localStorage has the flag', () => {
    const first = setup('/?dev=eldoria2393');
    first.hud.dispose();
    // Simulate a reload with a clean URL: the persisted flag must keep it unlocked.
    window.history.replaceState(null, '', '/');
    const second = setup('/', { resetStorage: false });
    openSettings(second.root);
    expect(second.root.querySelector('button[data-action="open-tester-sandbox"]')).not.toBeNull();
  });

  it('opens a modal with the spawner, skill setter, teleports and full restore controls', () => {
    const { root } = setup('/?dev=eldoria2393');
    openSandbox(root);
    const modal = root.querySelector('[data-role="tester-modal"]');
    expect(modal).not.toBeNull();
    const text = modal?.textContent ?? '';
    expect(text).toContain('Item Spawner');
    expect(text).toContain('Skill Level Setter');
    expect(text).toContain('Quick Teleports');
    expect(text).toContain('Full Restore');
    expect(root.querySelectorAll('button[data-action="sandbox-qty"]').length).toBe(4);
    expect(root.querySelectorAll('button[data-action="sandbox-teleport"]').length).toBe(3);
    expect(root.querySelector('[data-role="sandbox-search"]')).not.toBeNull();
    expect(root.querySelector('[data-role="sandbox-skill"]')).not.toBeNull();
    expect(root.querySelector('[data-role="sandbox-skill-level"]')).not.toBeNull();
  });

  it('filters the spawner list by name/id as the user types', () => {
    const { root } = setup('/?dev=eldoria2393');
    openSandbox(root);
    searchItems(root, 'shrimp');
    expect(itemCard(root, 'cooked_shrimp')).not.toBeNull();
    expect(itemCard(root, 'raw_shrimp')).not.toBeNull();
    expect(itemCard(root, 'coins')).toBeNull();
    searchItems(root, 'zzz-no-such-item');
    expect(root.textContent).toContain('No items match.');
    searchItems(root, '');
    expect(itemCard(root, 'coins')).not.toBeNull();
  });
});

describe('Tester Sandbox actions', () => {
  it('spawns items in the selected quantity (1/10/100/1000)', () => {
    const { root, engine } = setup('/?dev=eldoria2393');
    openSandbox(root);
    const before = countItem(engine.state.inventory, 'coins');

    (root.querySelector('button[data-action="sandbox-qty"][data-qty="1000"]') as HTMLButtonElement)
      .click();
    itemCard(root, 'coins').click();
    expect(countItem(engine.state.inventory, 'coins')).toBe(before + 1000);

    // Re-render after the spawn keeps the quantity selector on 1000.
    (root.querySelector('button[data-action="sandbox-qty"][data-qty="10"]') as HTMLButtonElement)
      .click();
    const shrimpBefore = countItem(engine.state.inventory, 'cooked_shrimp');
    itemCard(root, 'cooked_shrimp').click();
    expect(countItem(engine.state.inventory, 'cooked_shrimp')).toBe(shrimpBefore + 10);
  });

  it('adds 10k Gold with the dedicated button', () => {
    const { root, engine } = setup('/?dev=eldoria2393');
    openSandbox(root);
    const before = countItem(engine.state.inventory, 'coins');
    (root.querySelector('button[data-action="sandbox-gold"]') as HTMLButtonElement).click();
    expect(countItem(engine.state.inventory, 'coins')).toBe(before + 10000);
  });

  it('sets a skill to 1–99 and refreshes the displayed combat level', () => {
    const { root, engine } = setup('/?dev=eldoria2393');
    openSandbox(root);
    const select = root.querySelector('[data-role="sandbox-skill"]') as HTMLSelectElement;
    const levelInput = root.querySelector('[data-role="sandbox-skill-level"]') as HTMLInputElement;
    select.value = 'attack';
    levelInput.value = '99';
    (root.querySelector('button[data-action="sandbox-set-skill"]') as HTMLButtonElement).click();

    expect(engine.state.skills.attack.level).toBe(99);
    expect(engine.state.skills.attack.xp).toBe(XP_TABLE[99]);
    expect(root.textContent).toContain('Combat Lv: 35');
    expect(root.textContent).toContain('attack 99/99');
  });

  it('quick-teleports to Oakhaven, the Road and Dawnport and mirrors the pose', () => {
    const { root, engine, teleports } = setup('/?dev=eldoria2393');
    openSandbox(root);

    (root.querySelector('button[data-action="sandbox-teleport"][data-id="oakhaven"]') as HTMLButtonElement)
      .click();
    expect(engine.state.location).toBe('Oakhaven Keep');
    expect(engine.state.playerX).toBe(0);
    expect(engine.state.playerZ).toBe(4.4);
    expect(engine.state.playerRotY).toBeCloseTo(Math.PI);
    expect(teleports.at(-1)).toEqual({ x: 0, y: engine.state.playerY, z: 4.4, rotY: Math.PI });

    (root.querySelector('button[data-action="sandbox-teleport"][data-id="road"]') as HTMLButtonElement)
      .click();
    expect(engine.state.location).toBe("King's Road");
    expect(engine.state.playerX).toBe(34.5);
    expect(engine.state.playerZ).toBe(-2.5);
    expect(teleports.at(-1)).toEqual({ x: 34.5, y: engine.state.playerY, z: -2.5, rotY: 0 });

    (root.querySelector('button[data-action="sandbox-teleport"][data-id="dawnport"]') as HTMLButtonElement)
      .click();
    expect(engine.state.location).toBe('Dawnport');
    expect(engine.state.playerX).toBe(102);
    expect(engine.state.playerZ).toBe(6);
    expect(teleports.at(-1)).toEqual({ x: 102, y: engine.state.playerY, z: 6, rotY: 0 });
  });

  it('fully restores HP, PR and RN', () => {
    const { root, engine } = setup('/?dev=eldoria2393');
    openSandbox(root);
    engine.state.currentHp = 1;
    engine.state.runEnergy = 0;
    (root.querySelector('button[data-action="sandbox-full-restore"]') as HTMLButtonElement).click();

    expect(engine.state.currentHp).toBe(engine.state.skills.hitpoints.level);
    expect(engine.state.runEnergy).toBe(100);
    expect(
      root.querySelector('button[data-role="prayer-orb"]')?.getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('locks Dev Mode, clears the localStorage flag and hides the sandbox again', () => {
    const { root } = setup('/?dev=eldoria2393');
    openSettings(root);
    expect(root.querySelector('button[data-action="open-tester-sandbox"]')).not.toBeNull();

    (root.querySelector('button[data-action="lock-dev-mode"]') as HTMLButtonElement).click();
    expect(window.localStorage.getItem(DEV_MODE_STORAGE_KEY)).toBeNull();
    expect(root.querySelector('button[data-action="open-tester-sandbox"]')).toBeNull();
    expect(root.querySelector('button[data-action="lock-dev-mode"]')).toBeNull();
  });
});