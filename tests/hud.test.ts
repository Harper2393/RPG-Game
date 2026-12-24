// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem, findItemSlot } from '../src/engine/items';
import { SAVE_KEY, createMemoryStorage } from '../src/engine/persistence';
import { isPortraitViewport, lockLandscapeOrientation } from '../src/platform/orientation';
import { HudController } from '../src/ui/HudController';

describe('Forced-Landscape HUD, Tabs, Persistence Wiring & Orientation', () => {
  it('renders all 4 right-panel tabs with expected content (28 slots, 12 skills, 5 quests, 8 equipment slots)', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage });

    // Default tab: Inventory (28 slots)
    expect(root.querySelectorAll('.inv-slot').length).toBe(28);

    // Skills tab (12 skills including Crafting)
    (root.querySelector('button[data-tab="skills"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.skill-row').length).toBe(12);
    expect(root.querySelector('[data-skill="crafting"]')).not.toBeNull();

    // Quests tab (5 multi-step quests)
    (root.querySelector('button[data-tab="quests"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.quest-card').length).toBe(5);

    // Equipment tab (8 slots + combat bonuses)
    (root.querySelector('button[data-tab="equipment"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.equip-slot').length).toBe(8);
    expect(root.querySelector('.bonuses-box')?.textContent).toContain('Melee Atk');

    hud.dispose();
    root.remove();
  });

  it('wires Save, Load, and Reset buttons directly to storage', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage });

    addItem(engine.state.inventory, 'coins', 150);
    hud.renderAll();
    expect(root.querySelector('[data-role="gold-display"]')?.textContent).toContain('200');

    // Save
    (root.querySelector('button[data-action="save"]') as HTMLButtonElement).click();
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Saved');

    // Mutate state in memory then Load to restore saved Gold
    addItem(engine.state.inventory, 'coins', 500);
    (root.querySelector('button[data-action="load"]') as HTMLButtonElement).click();
    expect(countItem(engine.state.inventory, 'coins')).toBe(200);
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Loaded');

    // Reset clears save and restores initial 50 Gold
    (root.querySelector('button[data-action="reset"]') as HTMLButtonElement).click();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(countItem(engine.state.inventory, 'coins')).toBe(50);
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Reset');

    hud.dispose();
    root.remove();
  });

  it('wires Drink potion button, Artisan Workbench crafting tab, and Town Shops UI', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    // Drink potion from Inventory tab
    addItem(engine.state.inventory, 'attack_potion', 1);
    hud.renderAll();
    const potIdx = findItemSlot(engine.state.inventory, 'attack_potion');
    (root.querySelector(`button[data-action="select-slot"][data-slot="${potIdx}"]`) as HTMLButtonElement).click();
    const drinkBtn = root.querySelector('button[data-action="drink-slot"]') as HTMLButtonElement;
    expect(drinkBtn.disabled).toBe(false);
    drinkBtn.click();
    expect(engine.state.skillBoosts.attack).toBe(4);

    // Artisan -> Workbench (Crafting recipes)
    (root.querySelector('button[data-activity-tab="artisan"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="artisan-sub"][data-id="crafting"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="crafting-grid"]')?.children.length).toBeGreaterThan(10);

    // Town -> Shops -> Buy needle
    (root.querySelector('button[data-activity-tab="town"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="town-sub"][data-id="shops"]') as HTMLButtonElement).click();
    const coinsBefore = countItem(engine.state.inventory, 'coins');
    (root.querySelector('button[data-action="buy-item"][data-id="needle"]') as HTMLButtonElement).click();
    expect(countItem(engine.state.inventory, 'needle')).toBe(1);
    expect(countItem(engine.state.inventory, 'coins')).toBeLessThan(coinsBefore);

    hud.dispose();
    root.remove();
  });

  it('detects portrait vs landscape viewports and toggles rotate overlay cleanly', async () => {
    expect(isPortraitViewport(844, 390)).toBe(false);
    expect(isPortraitViewport(390, 844)).toBe(true);
    expect(isPortraitViewport(500, 500)).toBe(false);

    const lockRes = await lockLandscapeOrientation();
    expect(typeof lockRes.locked).toBe('boolean');

    const root = document.createElement('div');
    document.body.appendChild(root);
    const hud = new HudController({
      root,
      engine: new GameEngine(),
      storage: createMemoryStorage()
    });

    const hudRoot = root.querySelector('[data-role="hud-root"]')!;
    expect(hud.updateViewportOrientation(390, 844)).toBe(true);
    expect(hudRoot.classList.contains('is-portrait')).toBe(true);

    expect(hud.updateViewportOrientation(844, 390)).toBe(false);
    expect(hudRoot.classList.contains('is-portrait')).toBe(false);

    hud.dispose();
    root.remove();
  });
});
