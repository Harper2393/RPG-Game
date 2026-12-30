import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem, createEmptyInventory } from '../src/engine/items';

describe('Bank deposit / withdraw / deposit-inventory', () => {
  function emptyInv(engine: GameEngine): void {
    engine.state.inventory = createEmptyInventory();
    engine.state.bank = [];
  }

  it('deposits a stackable item from inventory into the bank', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    addItem(engine.state.inventory, 'coins', 100);
    const res = engine.deposit('coins', 40);
    expect(res.ok).toBe(true);
    expect(res.quantity).toBe(40);
    expect(countItem(engine.state.inventory, 'coins')).toBe(60);
    expect(countItem(engine.state.bank, 'coins')).toBe(40);
  });

  it('deposits non-stackable items into a single stacked bank slot', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    engine.state.inventory[0] = { itemId: 'bronze_sword', quantity: 1 };
    engine.state.inventory[1] = { itemId: 'bronze_sword', quantity: 1 };
    const res = engine.deposit('bronze_sword', 2);
    expect(res.ok).toBe(true);
    expect(res.quantity).toBe(2);
    expect(countItem(engine.state.bank, 'bronze_sword')).toBe(2);
    expect(engine.state.bank.filter((s) => s.itemId === 'bronze_sword').length).toBe(1);
    expect(engine.state.inventory[0]).toBeNull();
    expect(engine.state.inventory[1]).toBeNull();
  });

  it('withdraws from the bank back into inventory', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    engine.state.bank.push({ itemId: 'coins', quantity: 100 });
    const res = engine.withdraw('coins', 30);
    expect(res.ok).toBe(true);
    expect(res.quantity).toBe(30);
    expect(countItem(engine.state.bank, 'coins')).toBe(70);
    expect(countItem(engine.state.inventory, 'coins')).toBe(30);
  });

  it('supports All quantity by passing the full stack', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    addItem(engine.state.inventory, 'coins', 25);
    const all = countItem(engine.state.inventory, 'coins');
    const res = engine.deposit('coins', all);
    expect(res.ok).toBe(true);
    expect(res.quantity).toBe(25);
    expect(countItem(engine.state.inventory, 'coins')).toBe(0);
    expect(countItem(engine.state.bank, 'coins')).toBe(25);
  });

  it('fails to deposit more than is available', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    const res = engine.deposit('coins', 999);
    expect(res.ok).toBe(false);
    expect(countItem(engine.state.bank, 'coins')).toBe(0);
  });

  it('withdraws the available amount when the request exceeds the bank stack', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    engine.state.bank.push({ itemId: 'coins', quantity: 5 });
    const res = engine.withdraw('coins', 10);
    expect(res.ok).toBe(true);
    expect(res.quantity).toBe(5);
    expect(countItem(engine.state.bank, 'coins')).toBe(0);
    expect(countItem(engine.state.inventory, 'coins')).toBe(5);
  });

  it('depositInventory moves every inventory stack into the bank', () => {
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    emptyInv(engine);
    addItem(engine.state.inventory, 'coins', 50);
    engine.state.inventory[1] = { itemId: 'bronze_axe', quantity: 1 };
    const res = engine.depositInventory();
    expect(res.ok).toBe(true);
    expect(res.deposited).toBe(51);
    expect(countItem(engine.state.inventory, 'coins')).toBe(0);
    expect(countItem(engine.state.inventory, 'bronze_axe')).toBe(0);
    expect(countItem(engine.state.bank, 'coins')).toBe(50);
    expect(countItem(engine.state.bank, 'bronze_axe')).toBe(1);
  });
});
