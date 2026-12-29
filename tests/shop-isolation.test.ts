// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SHOPS_DATA } from '../src/data/shopsData';
import { addItem, countItem } from '../src/engine/items';
import { getShopBuyPrice, getShopSellPrice } from '../src/engine/shop';
import { createMemoryStorage } from '../src/engine/persistence';
import { GameEngine } from '../src/engine/game';
import { HudController } from '../src/ui/HudController';

function setupHud() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  const hud = new HudController({ root, engine, storage: createMemoryStorage() });
  return { root, engine, hud };
}

function shopModal(root: HTMLElement): HTMLElement {
  const modal = root.querySelector('[data-role="shop-modal"]');
  if (!modal) throw new Error('shop modal is not open');
  return modal as HTMLElement;
}

function buyItemIds(root: HTMLElement): string[] {
  return Array.from(
    root.querySelectorAll('[data-role="shop-buy-grid"] [data-action="buy-item"]')
  ).map((el) => el.getAttribute('data-id') ?? '');
}

function buyButton(root: HTMLElement, itemId: string): HTMLButtonElement {
  const button = root.querySelector(
    `[data-role="shop-buy-grid"] [data-action="buy-item"][data-id="${itemId}"]`
  ) as HTMLButtonElement | null;
  if (!button) throw new Error(`buy button for ${itemId} is not rendered`);
  return button;
}

function sellButton(root: HTMLElement, itemName: string): HTMLButtonElement | null {
  const button = Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      '[data-role="shop-sell-grid"] [data-action="sell-slot"]'
    )
  ).find((el) => el.textContent?.includes(itemName)) ?? null;
  return button;
}

describe('Shop isolation from the visited merchant', () => {
  it('renders no switcher and only the opened merchant stock for every shop', () => {
    for (const shop of SHOPS_DATA) {
      const { root, hud } = setupHud();
      hud.openTownShop(shop.id);

      const modal = shopModal(root);
      expect(modal.querySelector('.dialogue-speaker')?.textContent).toContain(shop.name);
      expect(modal.querySelector('.shop-merchant')?.textContent).toContain(shop.ownerName);
      expect(root.querySelectorAll('[data-action="select-shop"]')).toHaveLength(0);
      expect(modal.querySelector('.modal-subtabs')).toBeNull();

      const offered = buyItemIds(root);
      expect(new Set(offered)).toEqual(new Set(shop.stock.map((entry) => entry.itemId)));

      // Stock from any other merchant that this shop does not carry must never
      // be offered from this merchant's Buy grid.
      const foreignItems = SHOPS_DATA.flatMap((other) =>
        other.stock.map((entry) => entry.itemId)
      ).filter((itemId) => !shop.stock.some((entry) => entry.itemId === itemId));
      expect(foreignItems.length).toBeGreaterThan(0);
      for (const itemId of foreignItems) expect(offered).not.toContain(itemId);

      hud.dispose();
      root.remove();
    }
  });

  it('opening a second shop swaps the modal to that merchant only, with no switcher', () => {
    const { root, hud } = setupHud();
    hud.openTownShop('oakhaven_general');
    expect(buyItemIds(root)).toContain('chisel');
    expect(buyItemIds(root)).not.toContain('air_rune');

    hud.openTownShop('veylans_emporium');
    expect(shopModal(root).querySelector('.dialogue-speaker')?.textContent).toContain(
      "Veylan's Arcane"
    );
    expect(buyItemIds(root)).toContain('air_rune');
    expect(buyItemIds(root)).not.toContain('chisel');
    expect(root.querySelectorAll('[data-action="select-shop"]')).toHaveLength(0);
    expect(shopModal(root).querySelector('.modal-subtabs')).toBeNull();
  });

  it('buys only from the active merchant and at that merchant price', () => {
    const { root, engine, hud } = setupHud();
    addItem(engine.state.inventory, 'coins', 10000);

    hud.openTownShop('oakhaven_general');
    const chiselPrice = getShopBuyPrice('oakhaven_general', 'chisel');
    const coinsBeforeFirstBuy = countItem(engine.state.inventory, 'coins');
    buyButton(root, 'chisel').click();
    expect(countItem(engine.state.inventory, 'chisel')).toBe(1);
    expect(countItem(engine.state.inventory, 'coins')).toBe(coinsBeforeFirstBuy - chiselPrice);
    expect(root.querySelector('[data-action="buy-item"][data-id="air_rune"]')).toBeNull();

    hud.openTownShop('veylans_emporium');
    const runePrice = getShopBuyPrice('veylans_emporium', 'air_rune');
    expect(runePrice).toBeGreaterThan(0);
    const coinsBeforeSecondBuy = countItem(engine.state.inventory, 'coins');
    const airRunesBefore = countItem(engine.state.inventory, 'air_rune');
    buyButton(root, 'air_rune').click();
    expect(countItem(engine.state.inventory, 'air_rune')).toBe(airRunesBefore + 1);
    expect(countItem(engine.state.inventory, 'coins')).toBe(coinsBeforeSecondBuy - runePrice);
    expect(root.querySelector('[data-action="buy-item"][data-id="chisel"]')).toBeNull();
  });

  it('sells at the active merchant price and updates only that merchant\'s lists', () => {
    const { root, engine, hud } = setupHud();
    addItem(engine.state.inventory, 'healing_draught', 1);
    addItem(engine.state.inventory, 'coins', 10000);

    hud.openTownShop('oakhaven_general');
    const generalSell = getShopSellPrice('oakhaven_general', 'healing_draught');
    expect(sellButton(root, 'Healing Draught')?.textContent).toContain(`Sell ${generalSell}g`);

    hud.openTownShop('veylans_emporium');
    const veylanSell = getShopSellPrice('veylans_emporium', 'healing_draught');
    expect(veylanSell).not.toBe(generalSell);
    expect(sellButton(root, 'Healing Draught')?.textContent).toContain(`Sell ${veylanSell}g`);

    const coinsBefore = countItem(engine.state.inventory, 'coins');
    sellButton(root, 'Healing Draught')?.click();
    expect(countItem(engine.state.inventory, 'coins')).toBe(coinsBefore + veylanSell);
    expect(countItem(engine.state.inventory, 'healing_draught')).toBe(0);
  });

  it('does not fall back to another merchant for an unknown shop id', () => {
    const { root, hud } = setupHud();
    hud.openTownShop('not-a-real-shop');
    expect(root.querySelector('[data-role="shop-modal"]')).toBeNull();
    expect(root.querySelectorAll('[data-action="select-shop"]')).toHaveLength(0);
  });
});

describe('Shop modal PR #3 scroll and in-place list updates', () => {
  it('preserves the scroll container and refreshes BUY/SELL grids in place', () => {
    const { root, engine, hud } = setupHud();
    addItem(engine.state.inventory, 'coins', 10000);
    hud.openTownShop('oakhaven_general');

    const body = shopModal(root).querySelector('.dialogue-body') as HTMLElement;
    const buyGrid = root.querySelector('[data-role="shop-buy-grid"]') as HTMLElement;
    const sellGrid = root.querySelector('[data-role="shop-sell-grid"]') as HTMLElement;
    let scroll = 137;
    // jsdom has no layout engine; emulate the mobile scroll offset so the
    // preservation assertion is meaningful rather than always-zero.
    Object.defineProperty(body, 'scrollTop', {
      configurable: true,
      get: () => scroll,
      set: (value: number) => {
        scroll = value;
      }
    });

    const buyCountBefore = buyGrid.querySelectorAll('[data-action="buy-item"]').length;
    expect(sellGrid.textContent).not.toContain('Chisel');

    // A pure engine tick must not rebuild the modal or its scroll container.
    engine.tick(1);
    expect(shopModal(root).querySelector('.dialogue-body')).toBe(body);
    expect(root.querySelector('[data-role="shop-buy-grid"]')).toBe(buyGrid);
    expect(root.querySelector('[data-role="shop-sell-grid"]')).toBe(sellGrid);
    expect(body.scrollTop).toBe(137);

    // Buying rewrites only the grid contents; the scroll container survives and
    // the Sell grid is updated in place with the newly purchased item.
    buyButton(root, 'chisel').click();
    expect(shopModal(root).querySelector('.dialogue-body')).toBe(body);
    expect(root.querySelector('[data-role="shop-buy-grid"]')).toBe(buyGrid);
    expect(root.querySelector('[data-role="shop-sell-grid"]')).toBe(sellGrid);
    expect(body.scrollTop).toBe(137);
    expect(buyGrid.querySelectorAll('[data-action="buy-item"]').length).toBe(buyCountBefore);
    expect(sellGrid.textContent).toContain('Chisel');
  });
});