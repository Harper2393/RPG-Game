import { describe, expect, it } from 'vitest';
import {
  createEmptyInventory,
  getEquippedWeightKg,
  getInventoryWeightKg,
  getItemWeightKg,
  getTotalCarriedWeightKg,
  getWeightSummary
} from '../src/engine/items';
import {
  RUN_BASE_DRAIN_PER_TICK,
  RUN_REGEN_PER_TICK,
  getRunEnergyDrainMultiplier,
  getRunEnergyDrainPerTick,
  stepRunEnergy
} from '../src/engine/runEnergy';
import { createEmptyEquipment } from '../src/engine/equipment';
import { GameEngine } from '../src/engine/game';
import { createInitialGameState } from '../src/engine/state';

function stripToBare(state: ReturnType<typeof createInitialGameState>): void {
  state.equipment = createEmptyEquipment();
}

function equipIronPlate(state: ReturnType<typeof createInitialGameState>): void {
  state.equipment.body = { itemId: 'iron_body', quantity: 1 };
  state.equipment.legs = { itemId: 'iron_legs', quantity: 1 };
  state.equipment.head = { itemId: 'iron_helm', quantity: 1 };
  state.equipment.shield = { itemId: 'iron_shield', quantity: 1 };
}

/** Simulate `ticks` ticks of running (`tilesPerTick` tiles of movement per tick). */

describe('OSRS-style item weights (kg)', () => {
  it('assigns realistic weights per the requested bands', () => {
    // Cloth/leather gear ~1–3 kg
    expect(getItemWeightKg('leather_body')).toBe(2);
    expect(getItemWeightKg('leather_chaps')).toBe(1.5);
    expect(getItemWeightKg('travelers_cape')).toBe(1);
    // Bronze/iron armor pieces ~4–10 kg
    expect(getItemWeightKg('bronze_body')).toBe(5);
    expect(getItemWeightKg('iron_body')).toBe(8);
    expect(getItemWeightKg('iron_legs')).toBe(6);
    expect(getItemWeightKg('iron_shield')).toBe(8);
    // Steel/mithril/adamant/rune platebodies and shields ~8–14 kg
    expect(getItemWeightKg('steel_body')).toBe(12);
    expect(getItemWeightKg('mithril_body')).toBe(11);
    expect(getItemWeightKg('adamant_body')).toBe(14);
    expect(getItemWeightKg('rune_body')).toBe(14);
    expect(getItemWeightKg('rune_shield')).toBe(14);
    // Weapons ~1–6 kg
    expect(getItemWeightKg('bronze_sword')).toBe(2);
    expect(getItemWeightKg('steel_sword')).toBe(4);
    expect(getItemWeightKg('rune_scimitar')).toBe(6);
    // Ores/bars ~1–2 kg
    expect(getItemWeightKg('copper_ore')).toBe(1);
    expect(getItemWeightKg('iron_ore')).toBe(1.5);
    expect(getItemWeightKg('adamantite_ore')).toBe(2);
    expect(getItemWeightKg('bronze_bar')).toBe(1);
    expect(getItemWeightKg('rune_bar')).toBe(2);
  });

  it('treats unlisted items as weightless and counts stacked quantities', () => {
    expect(getItemWeightKg('sealed_dispatch')).toBe(0.2); // listed quest misc
    expect(getItemWeightKg('not_a_real_item')).toBe(0);
    // coins stack: 500 coins at 0.002 kg each = 1 kg
    expect(getInventoryWeightKg([{ itemId: 'coins', quantity: 500 }])).toBeCloseTo(1, 6);
    // arrows stack: 100 bronze arrows at 0.02 kg each = 2 kg
    expect(getInventoryWeightKg([{ itemId: 'bronze_arrow', quantity: 100 }])).toBeCloseTo(2, 6);
  });

  it('computes carried, equipped and total weight', () => {
    const state = createInitialGameState();
    state.equipment = createEmptyEquipment();
    state.inventory = createEmptyInventory();
    equipIronPlate(state);
    // iron helm 3 + body 8 + legs 6 + shield 8 = 25 kg equipped
    expect(getEquippedWeightKg(state.equipment)).toBe(25);
    expect(getInventoryWeightKg(state.inventory)).toBe(0);
    const summary = getWeightSummary(state.inventory, state.equipment);
    expect(summary.totalKg).toBe(25);
    expect(getTotalCarriedWeightKg(state)).toBe(25);
  });
});

describe('Run energy drain scaling with weight', () => {
  it('scales the drain multiplier from 1x to a 2x cap at 40 kg', () => {
    expect(getRunEnergyDrainMultiplier(0)).toBe(1);
    expect(getRunEnergyDrainMultiplier(10)).toBeCloseTo(1.25, 6);
    expect(getRunEnergyDrainMultiplier(20)).toBeCloseTo(1.5, 6);
    expect(getRunEnergyDrainMultiplier(40)).toBe(2);
    expect(getRunEnergyDrainMultiplier(999)).toBe(2); // capped
    expect(getRunEnergyDrainPerTick(40)).toBeCloseTo(RUN_BASE_DRAIN_PER_TICK * 2, 6);
  });

  it('drains faster the heavier the load when running', () => {
    const light = createInitialGameState();
    stripToBare(light);
    const heavy = createInitialGameState();
    stripToBare(heavy);
    equipIronPlate(heavy); // +25 kg vs unarmored

    expect(getRunEnergyDrainMultiplier(getTotalCarriedWeightKg(heavy))).toBeGreaterThan(
      getRunEnergyDrainMultiplier(getTotalCarriedWeightKg(light))
    );

    const ticks = 80;
    for (let i = 0; i < ticks; i++) {
      stepRunEnergy(light, 3.6); // running
      stepRunEnergy(heavy, 3.6); // running
    }
    expect(heavy.runEnergy).toBeLessThan(light.runEnergy);
    expect(heavy.runEnergy).toBeGreaterThan(0); // neither run fully dry, no clamp interference
    expect(light.runEnergy).toBeGreaterThan(0);
    // Heavy should drain at ~1.75x the light rate, so its loss is clearly larger.
    const lightLost = 100 - light.runEnergy;
    const heavyLost = 100 - heavy.runEnergy;
    expect(heavyLost).toBeGreaterThan(lightLost * 1.4);
  });

  it('keeps passive regeneration while walking or standing', () => {
    const state = createInitialGameState();
    stripToBare(state);
    equipIronPlate(state);
    state.runEnergy = 50;

    // Walking (~2.0 tiles/tick) regenerates even while heavily loaded.
    for (let i = 0; i < 50; i++) stepRunEnergy(state, 2.0);
    expect(state.runEnergy).toBeGreaterThan(50);
    expect(state.runEnergy).toBeCloseTo(50 + RUN_REGEN_PER_TICK * 50, 6);

    // Standing still regenerates too.
    for (let i = 0; i < 100; i++) stepRunEnergy(state, 0);
    expect(state.runEnergy).toBe(100); // capped at full
  });

  it('clamps at 0 and 100 and skips teleports', () => {
    const state = createInitialGameState();
    stripToBare(state);
    state.runEnergy = 0.5;
    stepRunEnergy(state, 3.6);
    expect(state.runEnergy).toBe(0);

    const capped = createInitialGameState();
    stripToBare(capped);
    capped.runEnergy = 100;
    stepRunEnergy(capped, 0);
    expect(capped.runEnergy).toBe(100);

    // Teleport/respawn does not drain or regen.
    const before = capped.runEnergy;
    const res = stepRunEnergy(capped, 1000);
    expect(res.energy).toBe(before);
    expect(res.drained).toBe(false);
    expect(res.regen).toBe(false);
  });
});

describe('Engine integration: movement drives run energy', () => {
  it('drains on running ticks and regens on walking ticks', () => {
    const engine = new GameEngine();
    engine.state.equipment = createEmptyEquipment();
    equipIronPlate(engine.state);
    engine.state.runEnergy = 100;

    // Prime position tracking, then run.
    engine.tick(1);
    for (let i = 0; i < 60; i++) {
      engine.state.playerX += 3.6; // running
      engine.tick(1);
    }
    expect(engine.state.runEnergy).toBeLessThan(100);
    expect(engine.state.runEnergy).toBeGreaterThan(0);

    // Now walk (~2.0 tiles/tick) — energy should recover.
    const drained = engine.state.runEnergy;
    for (let i = 0; i < 100; i++) {
      engine.state.playerX += 2.0;
      engine.tick(1);
    }
    expect(engine.state.runEnergy).toBeGreaterThan(drained);
  });

  it('heavier armor drains run energy faster than unarmored movement', () => {
    const light = new GameEngine();
    light.state.equipment = createEmptyEquipment();
    light.state.runEnergy = 100;

    const heavy = new GameEngine();
    heavy.state.equipment = createEmptyEquipment();
    equipIronPlate(heavy.state);
    heavy.state.runEnergy = 100;

    // Prime both, then run identically for 60 ticks.
    light.tick(1);
    heavy.tick(1);
    for (let i = 0; i < 60; i++) {
      light.state.playerX += 3.6;
      heavy.state.playerX += 3.6;
      light.tick(1);
      heavy.tick(1);
    }

    expect(heavy.state.runEnergy).toBeLessThan(light.state.runEnergy);
    const lightDropped = 100 - light.state.runEnergy;
    const heavyDropped = 100 - heavy.state.runEnergy;
    expect(heavyDropped).toBeGreaterThan(lightDropped * 1.4);
  });
});