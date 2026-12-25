// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem, findItemSlot } from '../src/engine/items';
import { SAVE_KEY, createMemoryStorage } from '../src/engine/persistence';
import { isPortraitViewport, lockLandscapeOrientation } from '../src/platform/orientation';
import { HudController } from '../src/ui/HudController';

describe('Full-Screen OSRS Corner HUD, Drawer, Modals, Persistence & Orientation', () => {
  it('omits bottom activity strips and renders collapsible right-edge OSRS drawer with 5 tabs', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage });

    // No bottom strip or fight/gather buttons
    expect(root.querySelector('.lower-strip')).toBeNull();
    expect(root.querySelectorAll('button[data-action="fight"]').length).toBe(0);
    expect(root.querySelectorAll('button[data-action="gather"]').length).toBe(0);

    // Drawer starts closed
    const drawer = root.querySelector('[data-role="right-drawer"]')!;
    expect(hud.isDrawerOpenState()).toBe(false);
    expect(drawer.classList.contains('is-collapsed')).toBe(true);

    // Open Combat Options tab
    const combatBtn = root.querySelector('button[data-tab="combat"]') as HTMLButtonElement;
    combatBtn.click();
    expect(hud.isDrawerOpenState()).toBe(true);
    expect(drawer.classList.contains('is-open')).toBe(true);
    expect(root.querySelectorAll('button[data-action="set-style"]').length).toBe(7);
    expect(root.querySelectorAll('button[data-action="set-spell"]').length).toBe(5);
    const retBtn = root.querySelector('button[data-action="toggle-auto-retaliate"]') as HTMLButtonElement;
    expect(retBtn).not.toBeNull();
    retBtn.click();
    expect(engine.state.autoRetaliate).toBe(false);

    // Clicking active tab again collapses drawer
    combatBtn.click();
    expect(hud.isDrawerOpenState()).toBe(false);
    expect(drawer.classList.contains('is-collapsed')).toBe(true);

    // Inventory tab (28 slots)
    (root.querySelector('button[data-tab="inventory"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.inv-slot').length).toBe(28);

    // Skills tab (12 skills)
    (root.querySelector('button[data-tab="skills"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.skill-row').length).toBe(12);
    expect(root.querySelector('[data-skill="crafting"]')).not.toBeNull();

    // Quests tab (5 quests)
    (root.querySelector('button[data-tab="quests"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.quest-card').length).toBe(5);

    // Equipment tab (8 slots + combat bonuses)
    (root.querySelector('button[data-tab="equipment"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.equip-slot').length).toBe(8);
    expect(root.querySelector('.bonuses-box')?.textContent).toContain('Melee Atk');

    hud.dispose();
    root.remove();
  });

  it('wires top-left orbs, gold counter, chatbox collapse, and Save/Load/Reset', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    let runState: boolean | null = null;
    const hud = new HudController({
      root,
      engine,
      storage,
      onRunToggle: (enabled) => {
        runState = enabled;
      }
    });

    expect(root.querySelector('[data-role="hp-orb"]')).not.toBeNull();
    expect(root.querySelector('[data-role="hp-text"]')?.textContent).toContain('10/10');
    (root.querySelector('button[data-role="prayer-orb"]') as HTMLButtonElement).click();
    expect(root.querySelector('button[data-role="prayer-orb"]')?.classList.contains('is-active')).toBe(true);
    (root.querySelector('button[data-role="run-orb"]') as HTMLButtonElement).click();
    expect(runState).toBe(false);

    // Bottom-left chat toggle
    const chatBtn = root.querySelector('button[data-action="toggle-chat"]') as HTMLButtonElement;
    expect(chatBtn.getAttribute('aria-expanded')).toBe('true');
    chatBtn.click();
    expect(chatBtn.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('[data-role="chat-panel"]')?.classList.contains('is-collapsed')).toBe(true);

    addItem(engine.state.inventory, 'coins', 150);
    hud.renderAll();
    expect(root.querySelector('[data-role="gold-display"]')?.textContent).toContain('200');

    // Save / Load / Reset
    (root.querySelector('button[data-action="save"]') as HTMLButtonElement).click();
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Saved');

    addItem(engine.state.inventory, 'coins', 500);
    (root.querySelector('button[data-action="load"]') as HTMLButtonElement).click();
    expect(countItem(engine.state.inventory, 'coins')).toBe(200);
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Loaded');

    (root.querySelector('button[data-action="reset"]') as HTMLButtonElement).click();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(countItem(engine.state.inventory, 'coins')).toBe(50);
    expect(root.querySelector('[data-role="save-badge"]')?.textContent).toBe('Reset');

    hud.dispose();
    root.remove();
  });

  it('wires Drink potion button, Station Modal crafting, and Town Shop Modal', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    addItem(engine.state.inventory, 'attack_potion', 1);
    hud.renderAll();
    const potIdx = findItemSlot(engine.state.inventory, 'attack_potion');
    (root.querySelector(`button[data-action="select-slot"][data-slot="${potIdx}"]`) as HTMLButtonElement).click();
    const drinkBtn = root.querySelector('button[data-action="drink-slot"]') as HTMLButtonElement;
    expect(drinkBtn.disabled).toBe(false);
    drinkBtn.click();
    expect(engine.state.skillBoosts.attack).toBe(4);

    // Station Modal
    hud.openStationModal('crafting');
    expect(root.querySelector('[data-role="station-modal"]')).not.toBeNull();
    expect(root.querySelector('[data-role="station-grid"]')?.children.length).toBeGreaterThan(10);

    // Shop Modal
    hud.openTownShop('oakhaven_general');
    expect(root.querySelector('[data-role="shop-modal"]')).not.toBeNull();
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

  it('wires Character Creation modal, appearance swatches, renaming, and NPC dialogue focus mode', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    const focusCalls: Array<{ mode: string; npcId?: string }> = [];
    const hud = new HudController({
      root,
      engine,
      storage,
      onCameraFocusChange: (mode, npcId) => {
        focusCalls.push({ mode, npcId });
      }
    });

    // Open Hero Creator from top-left nameplate button
    const nameBtn = root.querySelector('button[data-role="hero-name-btn"]') as HTMLButtonElement;
    expect(nameBtn).not.toBeNull();
    nameBtn.click();
    expect(root.querySelector('[data-role="char-create-modal"]')).not.toBeNull();
    expect(focusCalls[focusCalls.length - 1]).toEqual({ mode: 'character_creation', npcId: undefined });

    // Pick headgear, tunic, and cape swatches
    (root.querySelector('button[data-action="set-headgear"][data-id="helm"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-tunic"][data-id="#244c8a"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-cape"][data-id="#26452c"]') as HTMLButtonElement).click();
    expect(engine.state.appearance.headgear).toBe('helm');
    expect(engine.state.appearance.tunicColor).toBe('#244c8a');
    expect(engine.state.appearance.capeColor).toBe('#26452c');

    // Empty name validation shows inline note and keeps modal open
    const input = root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    input.value = '   ';
    (root.querySelector('button[data-action="save-char-create"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="char-create-note"]')).not.toBeNull();
    expect(root.querySelector('[data-role="char-create-modal"]')).not.toBeNull();

    // Direct engine normalization handles tabs and newlines
    expect(engine.setPlayerName('  Rowan\tof\nOakhaven  ').playerName).toBe('Rowan of Oakhaven');

    // Valid rename via HTML input saves, updates nameplate, closes modal, returns to gameplay camera
    const input2 = root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    input2.value = '  Rowan\tof   Oakhaven  ';
    (root.querySelector('button[data-action="save-char-create"]') as HTMLButtonElement).click();
    expect(engine.state.playerName).toBe('Rowan of Oakhaven');
    expect(root.querySelector('[data-role="char-create-modal"]')).toBeNull();
    expect(root.querySelector('button[data-role="hero-name-btn"]')?.textContent).toContain('Rowan of Oakhaven');
    expect(focusCalls[focusCalls.length - 1]).toEqual({ mode: 'gameplay', npcId: undefined });

    // NPC dialogue triggers npc_dialogue focus mode and returns gameplay on close
    hud.openNpcDialogue('elara');
    expect(focusCalls[focusCalls.length - 1]).toEqual({ mode: 'npc_dialogue', npcId: 'elara' });
    (root.querySelector('button[data-action="close-modal"]') as HTMLButtonElement).click();
    expect(focusCalls[focusCalls.length - 1]).toEqual({ mode: 'gameplay', npcId: undefined });

    hud.dispose();
    root.remove();
  });
});
