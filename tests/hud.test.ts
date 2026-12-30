// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { ALL_ITEMS, addItem, countItem, findItemSlot } from '../src/engine/items';
import { createMemoryStorage } from '../src/engine/persistence';
import { type SkillId } from '../src/engine/types';
import { MAX_LEVEL, xpForLevel } from '../src/engine/xp';
import { isPortraitViewport, lockLandscapeOrientation } from '../src/platform/orientation';
import { HudController } from '../src/ui/HudController';

describe('Full-Screen OSRS Corner HUD, Drawer, Modals, Persistence & Orientation', () => {
  it('omits bottom activity strips and renders collapsible right-edge OSRS drawer with 6 tabs', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    engine.state.characterCreated = true;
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
    expect(root.querySelectorAll('.quest-card').length).toBeGreaterThanOrEqual(5);

    // Equipment tab (8 slots + combat bonuses)
    (root.querySelector('button[data-tab="equipment"]') as HTMLButtonElement).click();
    expect(root.querySelectorAll('.equip-slot').length).toBe(8);
    expect(root.querySelector('.bonuses-box')?.textContent).toContain('Melee Atk');

    // Settings tab (6th rail tab) with Create / Customize Character button
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    expect(root.querySelector('button[data-role="settings-customize-btn"]')).not.toBeNull();
    expect(root.querySelectorAll('.rail-tab-btn').length).toBe(6);

    hud.dispose();
    root.remove();
  });

  it('wires top-left orbs, gold counter, chatbox collapse, and Save/Load/Reset', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    engine.state.characterCreated = true;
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


    hud.dispose();
    root.remove();
  });

  it('wires Drink potion button, Station Modal crafting, and Town Shop Modal', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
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
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    const hud = new HudController({
      root,
      engine,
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

  it('auto-launches Character Creation, validates 2-16 names, supports gender selection, and wires zoom controls', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    const focusCalls: Array<{ mode: string; npcId?: string; immediate?: boolean }> = [];
    const zoomCalls: number[] = [];
    const hud = new HudController({
      root,
      engine,
      storage,
      onCameraFocusChange: (mode, npcId, immediate) => {
        focusCalls.push({ mode, npcId, immediate });
      },
      onZoomChange: (dist) => {
        zoomCalls.push(dist);
      }
    });

    // Auto-opens on uncreated hero with immediate close-up
    expect(root.querySelector('[data-role="char-create-modal"]')).not.toBeNull();
    expect(focusCalls[0]).toEqual({
      mode: 'character_creation',
      npcId: undefined,
      immediate: true
    });

    // No starter-class picker remains; Gender sits directly below Hero Name.
    const charModal = root.querySelector('[data-role="char-create-modal"]') as HTMLElement;
    expect(charModal.textContent).not.toContain('STARTER CLASS');
    expect(charModal.textContent).not.toContain('Swordsman');
    expect(charModal.textContent).not.toContain('Archer');
    expect(charModal.textContent).not.toContain('Battlemage');
    expect(root.querySelector('button[data-action="set-class"]')).toBeNull();
    const heroInput = charModal.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    const genderLabel = heroInput.nextElementSibling as HTMLElement;
    expect(genderLabel.classList.contains('section-cap')).toBe(true);
    expect(genderLabel.textContent).toBe('Gender');
    expect(genderLabel.nextElementSibling).toBe(charModal.querySelector('.modal-subtabs'));

    // Hair style, hair color, skin tone, tunic, and cape swatches
    (root.querySelector('button[data-action="set-hair-style"][data-id="ponytail"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-hair-color"][data-id="#d4a24c"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-skin-color"][data-id="#c99b72"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-tunic"][data-id="#244c8a"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-action="set-cape"][data-id="#26452c"]') as HTMLButtonElement).click();
    expect(engine.state.appearance).toMatchObject({
      headgear: 'hair',
      hairStyle: 'ponytail',
      hairColor: '#d4a24c',
      skinColor: '#c99b72',
      tunicColor: '#244c8a',
      capeColor: '#26452c',
      gender: 'male'
    });

    // Gender selector swaps appearance without touching starter gear
    (root.querySelector('button[data-action="set-gender"][data-id="female"]') as HTMLButtonElement).click();
    expect(engine.state.appearance.gender).toBe('female');
    (root.querySelector('button[data-action="set-gender"][data-id="male"]') as HTMLButtonElement).click();
    expect(engine.state.appearance.gender).toBe('male');
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_sword');
    expect(engine.state.equipment.shield?.itemId).toBe('wooden_shield');

    // 2-16 character name validation rejects too-short and too-long names
    const input = root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    input.value = 'A';
    (root.querySelector('button[data-action="save-char-create"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="char-create-note"]')).not.toBeNull();
    expect(engine.state.characterCreated).toBe(false);

    const inputLong = root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    inputLong.value = 'ThisNameIsWayTooLongForEldoria';
    (root.querySelector('button[data-action="save-char-create"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="char-create-note"]')).not.toBeNull();
    expect(engine.state.characterCreated).toBe(false);

    // Direct engine whitespace normalization
    expect(engine.setPlayerName('  Rowan\tof\nVale  ').playerName).toBe('Rowan of Vale');

    // Valid name commits characterCreated=true and returns to gameplay camera
    const inputOk = root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    inputOk.value = 'Rowan Ashvale';
    (root.querySelector('button[data-action="save-char-create"]') as HTMLButtonElement).click();
    expect(engine.state.playerName).toBe('Rowan Ashvale');
    expect(engine.state.characterCreated).toBe(true);
    expect(root.querySelector('[data-role="char-create-modal"]')).toBeNull();
    expect(root.querySelector('button[data-role="hero-name-btn"]')?.textContent).toContain('Rowan Ashvale');
    expect(focusCalls[focusCalls.length - 1]).toEqual({
      mode: 'gameplay',
      npcId: undefined,
      immediate: undefined
    });

    // Settings tab button reopens Character Creation and collapses drawer
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    expect(hud.isDrawerOpenState()).toBe(true);
    (root.querySelector('button[data-role="settings-customize-btn"]') as HTMLButtonElement).click();
    expect(hud.isDrawerOpenState()).toBe(false);
    expect(root.querySelector('[data-role="char-create-modal"]')).not.toBeNull();
    (root.querySelector('button[data-action="close-modal"]') as HTMLButtonElement).click();

    // Top-right Zoom +/- buttons and slider fire onZoomChange
    (root.querySelector('button[data-action="zoom-in"]') as HTMLButtonElement).click();
    expect(zoomCalls[zoomCalls.length - 1]).toBeLessThan(9.4);
    (root.querySelector('button[data-action="zoom-out"]') as HTMLButtonElement).click();
    const slider = root.querySelector('input[data-role="zoom-slider"]') as HTMLInputElement;
    slider.value = '100';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(zoomCalls[zoomCalls.length - 1]).toBeCloseTo(2.2, 2);

    // NPC dialogue triggers npc_dialogue focus mode and returns gameplay on close
    hud.openNpcDialogue('elara');
    expect(focusCalls[focusCalls.length - 1]).toEqual({
      mode: 'npc_dialogue',
      npcId: 'elara',
      immediate: undefined
    });
    (root.querySelector('button[data-action="close-modal"]') as HTMLButtonElement).click();
    expect(focusCalls[focusCalls.length - 1]).toEqual({
      mode: 'gameplay',
      npcId: undefined,
      immediate: undefined
    });

    hud.dispose();
    root.remove();
  });
});

describe('Backpack slot short-tap (OSRS primary actions)', () => {
  function openInventoryWith(items: { itemId: string; quantity: number }[]) {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    for (const item of items) addItem(engine.state.inventory, item.itemId, item.quantity);
    const hud = new HudController({ root, engine, storage });
    (root.querySelector('button[data-tab="inventory"]') as HTMLButtonElement).click();
    return { root, engine, hud };
  }

  function pointerEvent(type: string, clientX: number, clientY: number): PointerEvent {
    const evt = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
    Object.defineProperty(evt, 'clientX', { value: clientX, configurable: true, writable: true });
    Object.defineProperty(evt, 'clientY', { value: clientY, configurable: true, writable: true });
    Object.defineProperty(evt, 'pointerId', { value: 1, configurable: true, writable: true });
    Object.defineProperty(evt, 'button', { value: 0, configurable: true, writable: true });
    return evt;
  }

  // Short tap on a filled inventory slot: pointerdown then pointerup at the
  // same point, no lift (hold-to-lift drag never starts).
  function tapSlot(root: HTMLElement, index: number): void {
    const slot = root.querySelector(`.inventory-grid .inv-slot[data-slot="${index}"]`) as HTMLElement;
    slot.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    slot.dispatchEvent(pointerEvent('pointerup', 100, 100));
  }

  it('executes Eat in one tap for food: HP restored up to max, item consumed, nothing selected', () => {
    const { root, engine, hud } = openInventoryWith([{ itemId: 'cooked_lobster', quantity: 1 }]);
    engine.state.currentHp = 4;
    const idx = findItemSlot(engine.state.inventory, 'cooked_lobster');
    tapSlot(root, idx);
    expect(engine.state.currentHp).toBe(10); // 4 + 12, capped at hitpoints level 10
    expect(engine.state.inventory[idx]).toBeNull();
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull();
    hud.dispose();
  });

  it('consumes only the tapped food slot when several are present', () => {
    const { root, engine, hud } = openInventoryWith([]);
    // Initial state carries cooked_shrimp x4 across four single-item slots.
    const shrimpSlots = engine.state.inventory
      .map((s, i) => (s?.itemId === 'cooked_shrimp' ? i : -1))
      .filter((i) => i >= 0);
    expect(shrimpSlots.length).toBe(4);
    engine.state.currentHp = 1;
    tapSlot(root, shrimpSlots[0]);
    expect(engine.state.currentHp).toBe(4); // 1 + 3
    expect(engine.state.inventory[shrimpSlots[0]]).toBeNull();
    expect(countItem(engine.state.inventory, 'cooked_shrimp')).toBe(3);
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull();
    hud.dispose();
  });

  it('executes Drink in one tap for a potion: boost applied, potion consumed', () => {
    const { root, engine, hud } = openInventoryWith([{ itemId: 'attack_potion', quantity: 1 }]);
    const idx = findItemSlot(engine.state.inventory, 'attack_potion');
    tapSlot(root, idx);
    expect(engine.state.skillBoosts.attack).toBe(4);
    expect(engine.state.inventory[idx]).toBeNull();
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull();
    hud.dispose();
  });

  it('executes Equip/Wield in one tap for gear: equipped and removed from the backpack', () => {
    const { root, engine, hud } = openInventoryWith([{ itemId: 'bronze_dagger', quantity: 1 }]);
    const idx = findItemSlot(engine.state.inventory, 'bronze_dagger');
    tapSlot(root, idx);
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_dagger');
    // The previously equipped bronze sword is displaced into the vacated slot.
    expect(engine.state.inventory[idx]?.itemId).toBe('bronze_sword');
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull();
    hud.dispose();
  });

  it.each([
    ['thread', 'Thread'],
    ['water_rune', 'Water Rune'],
    ['iron_bar', 'Iron Bar']
  ])('tapping %s selects it and reveals the action bar instead of dropping it', (itemId, name) => {
    const { root, engine, hud } = openInventoryWith([{ itemId, quantity: 1 }]);
    const idx = findItemSlot(engine.state.inventory, itemId);
    tapSlot(root, idx);
    const detail = root.querySelector('[data-role="inv-detail"]');
    expect(detail).not.toBeNull();
    expect(detail?.textContent).toContain(name);
    expect(engine.state.inventory[idx]).not.toBeNull(); // never dropped on a single tap
    hud.dispose();
  });

  it('still allows manual Drop after selecting a drop-only item', () => {
    const { root, engine, hud } = openInventoryWith([{ itemId: 'thread', quantity: 3 }]);
    const idx = findItemSlot(engine.state.inventory, 'thread');
    tapSlot(root, idx);
    expect(root.querySelector('[data-role="inv-detail"]')).not.toBeNull();
    (root.querySelector('button[data-action="drop-slot"]') as HTMLButtonElement).click();
    expect(engine.state.inventory[idx]).toBeNull();
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull();
    hud.dispose();
  });

  it('falls back to select + action bar when the primary action cannot run', () => {
    const { root, engine, hud } = openInventoryWith([{ itemId: 'cooked_shrimp', quantity: 1 }]);
    engine.state.eatCooldownTicks = 5;
    const idx = findItemSlot(engine.state.inventory, 'cooked_shrimp');
    tapSlot(root, idx);
    expect(engine.state.inventory[idx]).not.toBeNull(); // not consumed while on cooldown
    expect(root.querySelector('[data-role="inv-detail"]')).not.toBeNull();
    hud.dispose();
  });
});

describe('Bank modal: click-to-deposit / click-to-withdraw', () => {
  function pointerEvent(type: string, clientX: number, clientY: number): PointerEvent {
    const evt = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
    Object.defineProperty(evt, 'clientX', { value: clientX, configurable: true, writable: true });
    Object.defineProperty(evt, 'clientY', { value: clientY, configurable: true, writable: true });
    Object.defineProperty(evt, 'pointerId', { value: 1, configurable: true, writable: true });
    Object.defineProperty(evt, 'button', { value: 0, configurable: true, writable: true });
    return evt;
  }

  function tapSlot(root: HTMLElement, selector: string): void {
    const slot = root.querySelector(selector) as HTMLElement;
    slot.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    slot.dispatchEvent(pointerEvent('pointerup', 100, 100));
  }

  const roots: HTMLElement[] = [];
  const bankHuds: HudController[] = [];

  function openBankHud() {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    addItem(engine.state.inventory, 'cooked_shrimp', 6); // cooked_shrimp slot 6 becomes x10
    addItem(engine.state.inventory, 'coins', 100);
    engine.state.bank.push({ itemId: 'bronze_sword', quantity: 1 });
    engine.state.bank.push({ itemId: 'coins', quantity: 100 });
    const hud = new HudController({ root, engine, storage });
    hud.openBank();
    roots.push(root);
    bankHuds.push(hud);
    return { root, engine, hud };
  }

  afterEach(() => {
    for (const hud of bankHuds) hud.dispose();
    bankHuds.length = 0;
    for (const root of roots) root.remove();
    roots.length = 0;
    for (const el of document.querySelectorAll('.inv-drag-icon')) el.remove();
  });

  it('withdraws a tapped bank slot immediately using the default qty of 1', () => {
    const { root, engine, hud } = openBankHud();
    tapSlot(root, '[data-role="bank-bank-grid"] .inv-slot[data-slot="0"]');
    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(root.querySelector('.bank-slot.selected')).toBeNull();
    expect(engine.state.bank).toHaveLength(1); // bronze_sword withdrawn, coins x100 remains
    expect(countItem(engine.state.bank, 'bronze_sword')).toBe(0);
    expect(countItem(engine.state.inventory, 'bronze_sword')).toBe(1);
    // Already equipped bronze sword is not re-equipped / duplicated by the tap
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_sword');
    hud.dispose();
  });

  it('withdraws the active selector qty (5 / 10 / All) from a tapped bank slot', () => {
    const { root, engine, hud } = openBankHud();

    (root.querySelector('button[data-action="bank-qty"][data-qty="5"]') as HTMLButtonElement).click();
    tapSlot(root, '[data-role="bank-bank-grid"] .inv-slot[data-slot="1"]'); // bank coins x100
    expect(countItem(engine.state.bank, 'coins')).toBe(95);
    expect(countItem(engine.state.inventory, 'coins')).toBe(155); // 50 + 100 + 5

    (root.querySelector('button[data-action="bank-qty"][data-qty="all"]') as HTMLButtonElement).click();
    tapSlot(root, '[data-role="bank-bank-grid"] .inv-slot[data-slot="1"]');
    expect(countItem(engine.state.bank, 'coins')).toBe(0);
    expect(countItem(engine.state.inventory, 'coins')).toBe(250);
    hud.dispose();
  });

  it('deposits a tapped inventory slot inside the Bank modal immediately, never equips/eats/drinks', () => {
    const { root, engine, hud } = openBankHud();
    engine.state.currentHp = 4; // cooked_shrimp is food: tapping must NOT heal it

    (root.querySelector('button[data-action="bank-qty"][data-qty="5"]') as HTMLButtonElement).click();
    tapSlot(root, '[data-role="bank-inv-grid"] .inv-slot[data-slot="6"]'); // cooked_shrimp x10

    expect(engine.state.currentHp).toBe(4); // not eaten
    expect(countItem(engine.state.inventory, 'cooked_shrimp')).toBe(5);
    expect(countItem(engine.state.bank, 'cooked_shrimp')).toBe(5);
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_sword'); // not equipped
    hud.dispose();
  });

  it('deposits every stack of the item when All is selected', () => {
    const { root, engine, hud } = openBankHud();

    (root.querySelector('button[data-action="bank-qty"][data-qty="all"]') as HTMLButtonElement).click();
    tapSlot(root, '[data-role="bank-inv-grid"] .inv-slot[data-slot="6"]'); // cooked_shrimp x10

    expect(countItem(engine.state.inventory, 'cooked_shrimp')).toBe(0);
    expect(countItem(engine.state.bank, 'cooked_shrimp')).toBe(10);
    hud.dispose();
  });

  it('deposits from the Backpack side drawer while the Bank modal is open and never equips/eats/drinks/drops', () => {
    const { root, engine, hud } = openBankHud();
    engine.state.currentHp = 4;

    // Open the Backpack drawer on top of the open Bank modal.
    (root.querySelector('button[data-tab="inventory"]') as HTMLButtonElement).click();
    expect(hud.isDrawerOpenState()).toBe(true);
    expect(root.querySelector('.inventory-grid')).not.toBeNull();

    tapSlot(root, '.inventory-grid .inv-slot[data-slot="6"]'); // cooked_shrimp x10 (food)

    expect(engine.state.currentHp).toBe(4); // never eaten
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_sword'); // never equipped
    expect(root.querySelector('[data-role="inv-detail"]')).toBeNull(); // no action bar
    expect(countItem(engine.state.inventory, 'cooked_shrimp')).toBe(9);
    expect(countItem(engine.state.bank, 'cooked_shrimp')).toBe(1);
    hud.dispose();
  });

  it('fires exactly once: the synthesized iOS-style click after a tap is swallowed', () => {
    const { root, engine, hud } = openBankHud();
    const bankSlot = root.querySelector(
      '[data-role="bank-bank-grid"] .inv-slot[data-slot="0"]'
    ) as HTMLButtonElement;

    tapSlot(root, '[data-role="bank-bank-grid"] .inv-slot[data-slot="0"]'); // withdraw 1 via pointerup
    expect(countItem(engine.state.bank, 'bronze_sword')).toBe(0);
    expect(countItem(engine.state.inventory, 'bronze_sword')).toBe(1);

    bankSlot.click(); // synthesized click must not withdraw again (nothing left, but must not error/re-select)
    expect(countItem(engine.state.bank, 'bronze_sword')).toBe(0);
    expect(countItem(engine.state.inventory, 'bronze_sword')).toBe(1);
    expect(root.querySelector('.bank-slot.selected')).toBeNull();
    hud.dispose();
  });
});

describe('Station modal: wait for explicit recipe choice', () => {
  function makeHud() {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const storage = createMemoryStorage();
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    const hud = new HudController({ root, engine, storage });
    return { root, engine, hud };
  }

  it('cooking modal displays recipes and cooks nothing until a recipe is tapped and Cook is clicked', () => {
    const { root, engine, hud } = makeHud();

    hud.openStationModal('cooking');

    const modal = root.querySelector('[data-role="station-modal"]');
    expect(modal).not.toBeNull();
    expect(root.querySelectorAll('[data-role="station-grid"] .modal-item-card').length).toBeGreaterThan(0);

    // Opening the modal alone starts nothing and consumes nothing.
    expect(engine.state.activeTask.kind).toBe('idle');
    expect(countItem(engine.state.inventory, 'raw_shrimp')).toBe(2);

    // The Cook button is disabled until a recipe is chosen.
    const cookBtn = root.querySelector('button.btn-primary[data-action="cook"]') as HTMLButtonElement;
    expect(cookBtn.disabled).toBe(true);

    // Tapping a recipe selects it but starts nothing.
    const shrimpCard = root.querySelector(
      'button[data-action="select-station-recipe"][data-id="cook_shrimp"]'
    ) as HTMLButtonElement;
    shrimpCard.click();
    expect(root.querySelector('.modal-item-card.is-selected')).not.toBeNull();
    expect(engine.state.activeTask.kind).toBe('idle');
    expect(countItem(engine.state.inventory, 'raw_shrimp')).toBe(2);
    const cookBtnAfter = root.querySelector('button.btn-primary[data-action="cook"]') as HTMLButtonElement;
    expect(cookBtnAfter.disabled).toBe(false);

    // Clicking Cook starts the task (consumption happens later on tick completion).
    cookBtnAfter.click();
    expect(engine.state.activeTask.kind).toBe('cooking');
    expect((engine.state.activeTask as { kind: 'cooking'; recipeId: string }).recipeId).toBe('cook_shrimp');
    expect(countItem(engine.state.inventory, 'raw_shrimp')).toBe(2); // not consumed yet
    expect(root.querySelector('[data-role="station-modal"]')).toBeNull();

    hud.dispose();
    root.remove();
  });

  it('crafting modal displays recipes and crafts nothing until a recipe is tapped and Make is clicked', () => {
    const { root, engine, hud } = makeHud();
    addItem(engine.state.inventory, 'normal_logs', 1);

    hud.openStationModal('crafting');
    expect(root.querySelector('[data-role="station-modal"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-role="station-grid"] .modal-item-card').length).toBeGreaterThan(0);
    expect(engine.state.activeTask.kind).toBe('idle');

    const makeBtn = root.querySelector('button.btn-primary[data-action="craft"]') as HTMLButtonElement;
    expect(makeBtn.disabled).toBe(true);

    const shaftsCard = root.querySelector(
      'button[data-action="select-station-recipe"][data-id="craft_arrow_shafts"]'
    ) as HTMLButtonElement;
    shaftsCard.click();
    expect(root.querySelector('.modal-item-card.is-selected')).not.toBeNull();
    expect(engine.state.activeTask.kind).toBe('idle');
    const makeBtnAfter = root.querySelector('button.btn-primary[data-action="craft"]') as HTMLButtonElement;
    expect(makeBtnAfter.disabled).toBe(false);

    makeBtnAfter.click();
    expect(engine.state.activeTask.kind).toBe('crafting');
    expect((engine.state.activeTask as { kind: 'crafting'; recipeId: string }).recipeId).toBe('craft_arrow_shafts');

    hud.dispose();
    root.remove();
  });

  it('smithing modal displays recipes and smiths nothing until a recipe is tapped and Smith is clicked', () => {
    const { root, engine, hud } = makeHud();
    addItem(engine.state.inventory, 'copper_ore', 1);
    addItem(engine.state.inventory, 'tin_ore', 1);

    hud.openStationModal('smithing');
    expect(root.querySelector('[data-role="station-modal"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-role="station-grid"] .modal-item-card').length).toBeGreaterThan(0);
    expect(engine.state.activeTask.kind).toBe('idle');

    const smithBtn = root.querySelector('button.btn-primary[data-action="smith"]') as HTMLButtonElement;
    expect(smithBtn.disabled).toBe(true);

    const barCard = root.querySelector(
      'button[data-action="select-station-recipe"][data-id="smelt_bronze_bar"]'
    ) as HTMLButtonElement;
    barCard.click();
    expect(root.querySelector('.modal-item-card.is-selected')).not.toBeNull();
    expect(engine.state.activeTask.kind).toBe('idle');
    const smithBtnAfter = root.querySelector('button.btn-primary[data-action="smith"]') as HTMLButtonElement;
    expect(smithBtnAfter.disabled).toBe(false);

    smithBtnAfter.click();
    expect(engine.state.activeTask.kind).toBe('smithing');
    expect((engine.state.activeTask as { kind: 'smithing'; recipeId: string }).recipeId).toBe('smelt_bronze_bar');

    hud.dispose();
    root.remove();
  });

  it('switching station sub-tabs clears the chosen recipe', () => {
    const { root, hud } = makeHud();

    hud.openStationModal('cooking');
    const shrimpCard = root.querySelector(
      'button[data-action="select-station-recipe"][data-id="cook_shrimp"]'
    ) as HTMLButtonElement;
    shrimpCard.click();
    expect(root.querySelector('.modal-item-card.is-selected')).not.toBeNull();

    (root.querySelector('button[data-action="station-sub"][data-id="smithing"]') as HTMLButtonElement).click();
    expect(root.querySelector('.modal-item-card.is-selected')).toBeNull();
    const smithBtn = root.querySelector('button.btn-primary[data-action="smith"]') as HTMLButtonElement;
    expect(smithBtn.disabled).toBe(true);

    hud.dispose();
    root.remove();
  });
});

describe('Developer/Tester Sandbox (dev mode only)', () => {
  const ORIGINAL_SEARCH = window.location.search;

  function setDevUrl(enabled: boolean): void {
    // pushState updates location without triggering jsdom's "navigation not implemented".
    window.history.pushState(null, '', enabled ? '?dev=eldoria2393' : '');
  }

  afterEach(() => {
    window.history.pushState(null, '', ORIGINAL_SEARCH);
  });

  function makeHud(storage = createMemoryStorage()) {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    const hud = new HudController({ root, engine, storage });
    return { root, engine, hud, storage };
  }

  it('shows no dev controls to normal players without the secret URL', () => {
    setDevUrl(false);
    const { root, hud } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="tester-sandbox-btn"]')).toBeNull();
    expect(root.querySelector('[data-role="lock-dev-mode-btn"]')).toBeNull();
    expect(hud['devModeUnlocked']).toBe(false);
    hud.dispose();
    root.remove();
  });

  it('unlocks dev mode via ?dev=eldoria2393 and shows the Tester Sandbox button', () => {
    setDevUrl(true);
    const { root, hud, storage } = makeHud();
    expect(hud['devModeUnlocked']).toBe(true);
    expect(storage.getItem('eldoria_dev_mode_v1')).toBe('1');

    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    const sandboxBtn = root.querySelector('[data-role="tester-sandbox-btn"]') as HTMLButtonElement;
    const lockBtn = root.querySelector('[data-role="lock-dev-mode-btn"]') as HTMLButtonElement;
    expect(sandboxBtn).not.toBeNull();
    expect(lockBtn).not.toBeNull();

    hud.dispose();
    root.remove();
  });

  it('Lock Dev Mode hides dev controls and clears the persisted flag', () => {
    setDevUrl(true);
    const { root, hud, storage } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('[data-role="lock-dev-mode-btn"]') as HTMLButtonElement).click();

    expect(hud['devModeUnlocked']).toBe(false);
    expect(storage.getItem('eldoria_dev_mode_v1')).toBeNull();
    expect(root.querySelector('[data-role="tester-sandbox-btn"]')).toBeNull();
    expect(root.querySelector('[data-role="lock-dev-mode-btn"]')).toBeNull();

    hud.dispose();
    root.remove();
  });

  it('keeps dev mode unlocked in standalone mode via the persisted flag (no URL param)', () => {
    setDevUrl(false);
    const storage = createMemoryStorage();
    storage.setItem('eldoria_dev_mode_v1', '1');
    const { root, hud } = makeHud(storage);
    expect(hud['devModeUnlocked']).toBe(true);
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    expect(root.querySelector('[data-role="tester-sandbox-btn"]')).not.toBeNull();
    hud.dispose();
    root.remove();
  });

  it('opens the Tester Sandbox modal with all sections', () => {
    setDevUrl(true);
    const { root, hud } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-role="tester-sandbox-btn"]') as HTMLButtonElement).click();
    const modal = root.querySelector('[data-role="sandbox-modal"]');
    expect(modal).not.toBeNull();
    expect(root.querySelector('[data-role="sandbox-search"]')).not.toBeNull();
    expect(root.querySelector('[data-role="sandbox-item-list"]')).not.toBeNull();
    expect(root.querySelector('[data-role="sandbox-skill-list"]')).not.toBeNull();
    expect(root.querySelector('[data-action="full-restore"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-action="teleport-to"]').length).toBe(3);
    expect(root.querySelector('[data-action="spawn-gold"]')).not.toBeNull();

    // Close via backdrop click
    (root.querySelector('.sandbox-backdrop') as HTMLElement).click();
    expect(root.querySelector('[data-role="sandbox-modal"]')).toBeNull();

    hud.dispose();
    root.remove();
  });

  it('spawns items via the Item Spawner and grants instant gold', () => {
    setDevUrl(true);
    const { root, engine, hud } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-role="tester-sandbox-btn"]') as HTMLButtonElement).click();

    const logs = ALL_ITEMS.find((it) => it.id === 'normal_logs');
    expect(logs).not.toBeNull();
    const qty10 = root.querySelector(
      'button[data-action="spawn-item"][data-id="normal_logs"][data-qty="10"]'
    ) as HTMLButtonElement;
    expect(qty10).not.toBeNull();
    qty10.click();
    expect(countItem(engine.state.inventory, 'normal_logs')).toBe(10);

    const goldBtn = root.querySelector('[data-action="spawn-gold"]') as HTMLButtonElement;
    goldBtn.click();
    expect(countItem(engine.state.inventory, 'coins')).toBeGreaterThanOrEqual(10_000);

    hud.dispose();
    root.remove();
  });

  it('sets skill level, XP, and Combat Level via the Skill Level Editor', () => {
    setDevUrl(true);
    const { root, engine, hud } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-role="tester-sandbox-btn"]') as HTMLButtonElement).click();

    const skill = 'strength' as SkillId;
    const btn = root.querySelector(
      `button[data-action="set-skill-level"][data-skill="${skill}"][data-level="50"]`
    ) as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();

    expect(engine.state.skills[skill].level).toBe(50);
    expect(engine.state.skills[skill].xp).toBe(xpForLevel(50));
    expect(root.querySelector('[data-role="combat-level-val"]')?.textContent).toContain(
      String(calculateCombatLevelFromState(engine.state.skills))
    );

    // Max level cap
    const maxBtn = root.querySelector(
      `button[data-action="set-skill-level"][data-skill="${skill}"][data-level="99"]`
    ) as HTMLButtonElement;
    maxBtn.click();
    expect(engine.state.skills[skill].level).toBe(MAX_LEVEL);

    hud.dispose();
    root.remove();
  });

  it('teleports the player to sandbox destinations', () => {
    setDevUrl(true);
    const { root, engine, hud } = makeHud();
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-role="tester-sandbox-btn"]') as HTMLButtonElement).click();
    const dawnport = root.querySelector('[data-action="teleport-to"][data-idx="2"]') as HTMLButtonElement;
    dawnport.click();
    expect(engine.state.location).toBe('Dawnport');
    expect(engine.state.playerX).toBe(100);
    expect(engine.state.playerZ).toBe(6);
    hud.dispose();
    root.remove();
  });

  it('restores HP, Prayer and Run via Full Restore', () => {
    setDevUrl(true);
    const { root, engine, hud } = makeHud();
    engine.state.currentHp = 1;
    (root.querySelector('button[data-tab="settings"]') as HTMLButtonElement).click();
    (root.querySelector('button[data-role="tester-sandbox-btn"]') as HTMLButtonElement).click();
    const restoreBtn = root.querySelector('[data-action="full-restore"]') as HTMLButtonElement;
    restoreBtn.click();
    expect(engine.state.currentHp).toBe(Math.max(1, engine.state.skills.hitpoints.level));
    expect(hud['isPrayerActive']).toBe(true);
    expect(hud['isRunEnabled']).toBe(true);
    hud.dispose();
    root.remove();
  });
});

function calculateCombatLevelFromState(skills: Record<string, { level: number; xp: number }>): number {
  const base = 0.25 * (skills.defence.level + skills.hitpoints.level);
  const melee = 0.325 * (skills.attack.level + skills.strength.level);
  const ranged = 0.325 * Math.floor(skills.ranged.level * 1.5);
  const magic = 0.325 * Math.floor(skills.magic.level * 1.5);
  return Math.floor(base + Math.max(melee, ranged, magic));
}
