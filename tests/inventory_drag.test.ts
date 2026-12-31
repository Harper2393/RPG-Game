// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem } from '../src/engine/items';
import { SAVE_KEY, createMemoryStorage, loadGame } from '../src/engine/persistence';
import { HudController } from '../src/ui/HudController';

function pointerEvent(type: string, clientX: number, clientY: number): PointerEvent {
  const evt = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.defineProperty(evt, 'clientX', { value: clientX, configurable: true, writable: true });
  Object.defineProperty(evt, 'clientY', { value: clientY, configurable: true, writable: true });
  Object.defineProperty(evt, 'pointerId', { value: 1, configurable: true, writable: true });
  Object.defineProperty(evt, 'button', { value: 0, configurable: true, writable: true });
  return evt;
}

let roots: HTMLElement[] = [];
let huds: HudController[] = [];

function openInventoryTab() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const storage = createMemoryStorage();
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  const hud = new HudController({ root, engine, storage });
  (root.querySelector('button[data-tab="inventory"]') as HTMLButtonElement).click();
  roots.push(root);
  huds.push(hud);
  return { root, engine, storage, hud };
}

function openBankWith(items: { itemId: string; quantity: number }[]) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const storage = createMemoryStorage();
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  for (const item of items) engine.state.bank.push({ ...item });
  const hud = new HudController({ root, engine, storage });
  hud.openBank();
  roots.push(root);
  huds.push(hud);
  return { root, engine, storage, hud };
}

function slotEl(root: HTMLElement, grid: 'inventory' | 'bank', index: number): HTMLElement | null {
  const container = grid === 'bank' ? '[data-role="bank-bank-grid"]' : '.inventory-grid';
  return root.querySelector(`${container} .inv-slot[data-slot="${index}"]`);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  for (const el of document.querySelectorAll('.inv-drag-icon')) el.remove();
  for (const hud of huds) hud.dispose();
  for (const root of roots) root.remove();
  roots = [];
  huds = [];
});

describe('GameEngine slot reordering (inventory & bank)', () => {
  it('swaps two inventory slots and emits', () => {
    const engine = new GameEngine();
    engine.state.inventory[0] = { itemId: 'coins', quantity: 50 };
    engine.state.inventory[1] = { itemId: 'bronze_axe', quantity: 1 };
    let emits = 0;
    engine.subscribe(() => {
      emits += 1;
    });
    engine.swapInventorySlots(0, 1);
    expect(engine.state.inventory[0]?.itemId).toBe('bronze_axe');
    expect(engine.state.inventory[1]?.itemId).toBe('coins');
    expect(emits).toBe(1);
  });

  it('swaps two bank slots', () => {
    const engine = new GameEngine();
    engine.state.bank.push({ itemId: 'bronze_sword', quantity: 1 }, { itemId: 'iron_sword', quantity: 1 });
    engine.swapBankSlots(0, 1);
    expect(engine.state.bank[0]?.itemId).toBe('iron_sword');
    expect(engine.state.bank[1]?.itemId).toBe('bronze_sword');
  });

  it('ignores invalid or identical indices', () => {
    const engine = new GameEngine();
    engine.state.inventory[0] = { itemId: 'coins', quantity: 1 };
    engine.swapInventorySlots(0, 0);
    engine.swapInventorySlots(0, 99);
    engine.swapInventorySlots(-1, 1);
    expect(engine.state.inventory[0]?.itemId).toBe('coins');
  });
});

describe('OSRS hold-to-lift item dragging (pointer events)', () => {
  it('lifts the item after ~350ms hold with a floating icon', () => {
    const { root, hud } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!;
    expect(slot0.querySelector('[data-role="item-icon"]')).not.toBeNull();

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    vi.advanceTimersByTime(349);
    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(slot0.classList.contains('is-dragging')).toBe(false);

    vi.advanceTimersByTime(1);
    const icon = document.querySelector('.inv-drag-icon') as HTMLElement | null;
    expect(icon).not.toBeNull();
    expect(slot0.classList.contains('is-dragging')).toBe(true);
    expect(icon?.style.left).toBe('100px');
    expect(icon?.style.top).toBe('100px');
    // Icon carries the lifted item's sprite
    expect(icon?.querySelector('svg')).not.toBeNull();
    hud.dispose();
  });

  it('does not lift on an empty slot', () => {
    const { root } = openInventoryTab();
    const empty = slotEl(root, 'inventory', 20)!;
    expect(empty.classList.contains('empty')).toBe(true);
    empty.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    vi.advanceTimersByTime(500);
    expect(document.querySelector('.inv-drag-icon')).toBeNull();
  });

  it('drags to another slot, swaps items, and persists order to eldoria_rpg_save_v1', () => {
    const { root, engine, storage, hud } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!; // coins x50
    const slot5 = slotEl(root, 'inventory', 5)!; // apprentice_staff

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    vi.advanceTimersByTime(350); // lift
    expect(document.querySelector('.inv-drag-icon')).not.toBeNull();

    slot5.dispatchEvent(pointerEvent('pointermove', 140, 140)); // hover target slot
    slot5.dispatchEvent(pointerEvent('pointerup', 140, 140)); // drop -> swap

    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(slot0.classList.contains('is-dragging')).toBe(false);
    expect(slot5.classList.contains('is-drag-over')).toBe(false);

    expect(engine.state.inventory[0]?.itemId).toBe('apprentice_staff');
    expect(engine.state.inventory[0]?.quantity).toBe(1);
    expect(engine.state.inventory[5]?.itemId).toBe('coins');
    expect(engine.state.inventory[5]?.quantity).toBe(50);

    const saved = JSON.parse(storage.getItem(SAVE_KEY)!);
    expect(saved.inventory[0]?.itemId).toBe('apprentice_staff');
    expect(saved.inventory[5]?.itemId).toBe('coins');

    // Order survives a load round-trip
    const loaded = loadGame(storage);
    expect(loaded.state.inventory[0]?.itemId).toBe('apprentice_staff');
    expect(loaded.state.inventory[5]?.itemId).toBe('coins');
    hud.dispose();
  });

  it('moving onto an empty slot moves the item there', () => {
    const { root, engine } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!; // coins x50
    const slot20 = slotEl(root, 'inventory', 20)!; // empty

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    vi.advanceTimersByTime(350);
    slot20.dispatchEvent(pointerEvent('pointermove', 500, 500));
    slot20.dispatchEvent(pointerEvent('pointerup', 500, 500));

    expect(engine.state.inventory[0]).toBeNull();
    expect(engine.state.inventory[20]?.itemId).toBe('coins');
    expect(engine.state.inventory[20]?.quantity).toBe(50);
  });

  it('release on the same slot without dragging still opens "Choose Option"', () => {
    const { root, hud } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!;

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    slot0.dispatchEvent(pointerEvent('pointerup', 100, 100)); // short tap, no lift

    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(root.querySelector('[data-role="inv-detail"]')).not.toBeNull();
    expect(root.querySelector('[data-role="inv-detail"]')?.textContent).toContain('Coins');
    hud.dispose();
  });

  it('movement over 8px before the hold expires cancels the lift (pan-y scroll stays usable)', () => {
    const { root } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!;
    const slot1 = slotEl(root, 'inventory', 1)!;

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    slot1.dispatchEvent(pointerEvent('pointermove', 130, 100)); // > 8px away
    vi.advanceTimersByTime(1000);
    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(slot0.classList.contains('is-dragging')).toBe(false);

    // The slot is still tappable afterwards: short tap opens Choose Option
    slot0.dispatchEvent(pointerEvent('pointerup', 100, 100));
    expect(root.querySelector('[data-role="inv-detail"]')).not.toBeNull();
  });

  it('releasing on the source slot after a lift cancels without swapping', () => {
    const { root, engine } = openInventoryTab();
    const slot0 = slotEl(root, 'inventory', 0)!;

    slot0.dispatchEvent(pointerEvent('pointerdown', 100, 100));
    vi.advanceTimersByTime(350); // lift
    slot0.dispatchEvent(pointerEvent('pointermove', 105, 100));
    slot0.dispatchEvent(pointerEvent('pointerup', 105, 100)); // back on source, no swap target

    expect(engine.state.inventory[0]?.itemId).toBe('coins');
    expect(document.querySelector('.inv-drag-icon')).toBeNull();
  });
});

describe('Bank drag-and-drop (deposit / withdraw / reorder)', () => {
  it('reorders bank slots and persists the new order', () => {
    const { root, engine, storage } = openBankWith([
      { itemId: 'bronze_sword', quantity: 1 },
      { itemId: 'iron_sword', quantity: 1 }
    ]);
    const b0 = slotEl(root, 'bank', 0)!;
    const b1 = slotEl(root, 'bank', 1)!;

    b0.dispatchEvent(pointerEvent('pointerdown', 200, 300));
    vi.advanceTimersByTime(350);
    b1.dispatchEvent(pointerEvent('pointermove', 260, 300));
    b1.dispatchEvent(pointerEvent('pointerup', 260, 300));

    expect(engine.state.bank[0]?.itemId).toBe('iron_sword');
    expect(engine.state.bank[1]?.itemId).toBe('bronze_sword');
    const saved = JSON.parse(storage.getItem(SAVE_KEY)!);
    expect(saved.bank[0]?.itemId).toBe('iron_sword');
    expect(saved.bank[1]?.itemId).toBe('bronze_sword');
  });

  it('drags an inventory slot onto the bank to deposit the whole stack', () => {
    const { root, engine, storage, hud } = openInventoryTab();
    addItem(engine.state.inventory, 'coins', 60); // slot 0 coins x110
    engine.state.bank.push({ itemId: 'rune', quantity: 1 }); // give the bank a target slot
    hud.openBank();

    const inv0 = slotEl(root, 'inventory', 0)!;
    const bank0 = slotEl(root, 'bank', 0)!; // filled target slot

    inv0.dispatchEvent(pointerEvent('pointerdown', 200, 300));
    vi.advanceTimersByTime(350);
    bank0.dispatchEvent(pointerEvent('pointermove', 400, 300));
    bank0.dispatchEvent(pointerEvent('pointerup', 400, 300));

    expect(countItem(engine.state.inventory, 'coins')).toBe(0);
    expect(countItem(engine.state.bank, 'coins')).toBe(110);
    expect(engine.state.bank.find((s) => s.itemId === 'rune')).not.toBeNull();
    const saved = JSON.parse(storage.getItem(SAVE_KEY)!) as {
      inventory: Array<{ itemId?: string; quantity?: number } | null>;
      bank: Array<{ itemId?: string; quantity?: number }>;
    };
    expect(saved.inventory.find((s) => s?.itemId === 'coins')).toBeUndefined();
    expect(saved.bank.find((s) => s.itemId === 'coins')?.quantity).toBe(110);
    hud.dispose();
  });

  it('drags a bank slot onto the inventory to withdraw the whole stack', () => {
    const { root, engine, storage, hud } = openBankWith([{ itemId: 'coins', quantity: 90 }]);
    // inventory already holds coins x50 at slot 0; withdrawn stack merges onto it
    expect(countItem(engine.state.inventory, 'coins')).toBe(50);

    const bank0 = slotEl(root, 'bank', 0)!;
    const inv5 = slotEl(root, 'inventory', 5)!;

    bank0.dispatchEvent(pointerEvent('pointerdown', 200, 300));
    vi.advanceTimersByTime(350);
    inv5.dispatchEvent(pointerEvent('pointermove', 200, 300));
    inv5.dispatchEvent(pointerEvent('pointerup', 200, 300));

    expect(engine.state.bank).toHaveLength(0);
    expect(countItem(engine.state.inventory, 'coins')).toBe(140);
    const saved = JSON.parse(storage.getItem(SAVE_KEY)!);
    expect(saved.bank).toEqual([]);
    expect(
      saved.inventory.find((s: { itemId?: string; quantity?: number } | null) => s?.itemId === 'coins')?.quantity
    ).toBe(140);
    hud.dispose();
  });

  it('short tap on a bank slot withdraws it immediately (qty 1)', () => {
    const { root, engine, hud } = openBankWith([{ itemId: 'bronze_sword', quantity: 1 }]);
    const b0 = slotEl(root, 'bank', 0)!;

    b0.dispatchEvent(pointerEvent('pointerdown', 200, 300));
    b0.dispatchEvent(pointerEvent('pointerup', 200, 300));

    expect(document.querySelector('.inv-drag-icon')).toBeNull();
    expect(root.querySelector('.bank-slot.selected')).toBeNull();
    expect(engine.state.bank).toHaveLength(0);
    expect(countItem(engine.state.inventory, 'bronze_sword')).toBe(1);
    hud.dispose();
  });
});

describe('Scrolling is not hijacked by drag gestures', () => {
  it('styles.css keeps touch-action: pan-y on scroll containers', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).toContain('.drawer-body {');
    expect(css).toContain('touch-action: pan-y;');
    expect(css).toContain('.bank-grid {');
    expect(css).toContain('.inv-drag-icon');
  });
});

