// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ITEMS_DATA } from '../src/data/itemsData';
import { ENEMIES_DATA } from '../src/data/enemiesData';
import { GATHERING_NODES_DATA } from '../src/data/skillsData';
import { GameEngine } from '../src/engine/game';
import { addItem } from '../src/engine/items';
import { createMemoryStorage } from '../src/engine/persistence';
import {
  ACTOR_RADIUS,
  KEEP_HALF_X,
  NORTH_WALL_Z,
  POND_CENTER_X,
  POND_CENTER_Z,
  SOUTH_WALL_Z,
  SceneShell,
  getTerrainHeight,
  isOnCoastalDock
} from '../src/renderer/SceneShell';
import { HudController } from '../src/ui/HudController';
import { getEmptyEquipSlotIconSvg, getItemIconSvg } from '../src/ui/itemIcons';
import { EQUIPMENT_SLOTS } from '../src/engine/types';

describe('World Collision, Enlarged Keep, Outer Zones & Illustrated Item Icons', () => {
  let container: HTMLDivElement;
  let shell: SceneShell;

  beforeAll(() => {
    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    shell = new SceneShell(container);
  });

  afterAll(() => {
    shell.dispose();
    container.remove();
  });

  it('1. strictly blocks stepping onto courtyard pond water and off-dock ocean water', () => {
    const col = shell.getWorldCollision();

    // Courtyard SW pond center is water-blocked
    expect(col.isWaterBlocked(POND_CENTER_X, POND_CENTER_Z, ACTOR_RADIUS)).toBe(true);
    const pondMove = col.resolveMovement(
      POND_CENTER_X + 5.8,
      POND_CENTER_Z,
      POND_CENTER_X,
      POND_CENTER_Z,
      ACTOR_RADIUS
    );
    expect(pondMove.blocked).toBe(true);
    expect(col.isWaterBlocked(pondMove.x, pondMove.z, ACTOR_RADIUS)).toBe(false);

    // Off-dock Saltmere Cove ocean is water-blocked
    expect(isOnCoastalDock(22, 48)).toBe(false);
    expect(getTerrainHeight(22, 48)).toBeLessThan(-0.18);
    expect(col.isWaterBlocked(22, 48, ACTOR_RADIUS)).toBe(true);

    const oceanMove = col.resolveMovement(10, 29.0, 10, 48.0, ACTOR_RADIUS);
    expect(oceanMove.blocked).toBe(true);
    expect(col.isWaterBlocked(oceanMove.x, oceanMove.z, ACTOR_RADIUS)).toBe(false);
    expect(oceanMove.z).toBeLessThan(36.0);
  });

  it('2. blocks walking through Saltmere Cove boardwalk side-rails & dead-end tips while allowing landward entry/exit', () => {
    const col = shell.getWorldCollision();

    // Attempting to walk laterally left/right off main pier from (0, 44) into ocean is blocked by side rails
    const offLeft = col.resolveMovement(0, 38, -6, 38, ACTOR_RADIUS);
    expect(offLeft.blocked).toBe(true);
    expect(offLeft.x).toBeGreaterThan(-2.1);

    const offRight = col.resolveMovement(0, 38, 6, 38, ACTOR_RADIUS);
    expect(offRight.blocked).toBe(true);
    expect(offRight.x).toBeLessThan(2.1);

    // Attempting to walk off the seaward tip of main pier (z = 56) is blocked by dead-end rail
    const offTip = col.resolveMovement(0, 48, 0, 56, ACTOR_RADIUS);
    expect(offTip.blocked).toBe(true);
    expect(offTip.z).toBeLessThan(52.5);

    // Attempting to walk off west wing pier north/south side rails from (-10, 43.5) is blocked
    const offWingNorth = col.resolveMovement(-10, 43.5, -10, 38.0, ACTOR_RADIUS);
    expect(offWingNorth.blocked).toBe(true);
    expect(offWingNorth.z).toBeGreaterThan(41.7);

    const offWingSouth = col.resolveMovement(-10, 43.5, -10, 49.0, ACTOR_RADIUS);
    expect(offWingSouth.blocked).toBe(true);
    expect(offWingSouth.z).toBeLessThan(45.5);

    const offWingWest = col.resolveMovement(-10, 43.5, -18.0, 43.5, ACTOR_RADIUS);
    expect(offWingWest.blocked).toBe(true);
    expect(offWingWest.x).toBeGreaterThan(-14.4);

    // Entering and exiting via the open landward end (0, 30 <-> 34) succeeds cleanly
    const enterRes = col.resolveMovement(0, 30.0, 0, 34.0, ACTOR_RADIUS);
    expect(enterRes.z).toBeGreaterThan(33.5);
    const exitRes = col.resolveMovement(0, 34.0, 0, 30.0, ACTOR_RADIUS);
    expect(exitRes.z).toBeLessThan(30.5);
  });

  it('3. enforces boulder, tree, fountain & keep wall colliders with zero clipping', () => {
    const col = shell.getWorldCollision();
    const colliders = shell.getColliders();

    const oreCols = colliders.filter((c) => c.tag === 'ore_rock');
    const treeCols = colliders.filter((c) => c.tag === 'tree' || c.tag === 'palm_tree');
    const wallCols = colliders.filter((c) => c.tag === 'keep_wall');
    const railCols = colliders.filter((c) => c.tag === 'dock_rail' || c.tag === 'pond_dock_rail');

    expect(oreCols.length).toBeGreaterThanOrEqual(12);
    expect(treeCols.length).toBeGreaterThanOrEqual(40);
    expect(wallCols.length).toBeGreaterThanOrEqual(6);
    expect(railCols.length).toBeGreaterThanOrEqual(12);

    // Attempt to walk straight into starter copper mining rock (16.2, 4.4)
    const copperRock = oreCols.find((c) => c.kind === 'circle' && c.id === 'copper_rock')!;
    expect(copperRock.kind).toBe('circle');
    if (copperRock.kind === 'circle') {
      const rockMove = col.resolveMovement(copperRock.x - 3.5, copperRock.z, copperRock.x, copperRock.z, ACTOR_RADIUS);
      expect(rockMove.blocked).toBe(true);
      const distToRockCenter = Math.hypot(rockMove.x - copperRock.x, rockMove.z - copperRock.z);
      expect(distToRockCenter).toBeGreaterThanOrEqual(copperRock.radius + ACTOR_RADIUS - 0.05);
    }

    // Attempt to walk straight through the solid North Curtain Wall outside the gatehouse arch
    const wallMove = col.resolveMovement(-10, -12, -10, -20, ACTOR_RADIUS);
    expect(wallMove.blocked).toBe(true);
    expect(wallMove.z).toBeGreaterThan(NORTH_WALL_Z + 0.8);

    // Attempt to walk straight through the Central Fountain (0, 0)
    const ftnMove = col.resolveMovement(0, 4.4, 0, 0, ACTOR_RADIUS);
    expect(ftnMove.blocked).toBe(true);
    expect(Math.hypot(ftnMove.x, ftnMove.z)).toBeGreaterThanOrEqual(2.22 + ACTOR_RADIUS - 0.05);
  });

  it('4. expands Oakhaven Keep to >= 40x30 units and populates Saltmere Cove & North Twilight Woods', () => {
    const keepWidth = KEEP_HALF_X * 2;
    const keepDepth = SOUTH_WALL_Z - NORTH_WALL_Z;
    expect(keepWidth).toBeGreaterThanOrEqual(40);
    expect(keepDepth).toBeGreaterThanOrEqual(30);

    // New enemy data & spawns
    expect(ENEMIES_DATA.some((e) => e.id === 'coastal_crab')).toBe(true);
    expect(ENEMIES_DATA.some((e) => e.id === 'cove_pirate')).toBe(true);
    const monsters = shell.getMonsters();
    expect(monsters.some((m) => m.enemyId === 'coastal_crab' && m.homeZ > 22)).toBe(true);
    expect(monsters.some((m) => m.enemyId === 'cove_pirate' && m.homeZ > 22)).toBe(true);
    expect(monsters.some((m) => m.enemyId === 'frost_wraith' && m.homeZ < -17)).toBe(true);
    expect(monsters.some((m) => m.enemyId === 'adamant_golem' && m.homeZ < -17)).toBe(true);

    // New maple_tree & maple_logs gathering node
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'maple_tree')).toBe(true);
    expect(ITEMS_DATA.some((i) => i.id === 'maple_logs')).toBe(true);
    const catalog = shell.getInteractiveCatalog();
    expect(catalog.some((c) => c.id === 'maple_tree')).toBe(true);
    expect(catalog.some((c) => c.id === 'yew_tree')).toBe(true);
    expect(catalog.some((c) => c.id === 'copper_rock')).toBe(true);
    expect(catalog.some((c) => c.id === 'tin_rock')).toBe(true);
    expect(catalog.some((c) => c.id === 'iron_rock')).toBe(true);
    expect(catalog.some((c) => c.id === 'coal_rock')).toBe(true);
    expect(catalog.some((c) => c.id === 'lobster_spot')).toBe(true);
  });

  it('5. renders valid illustrated SVG item icons for every item and inside Backpack & Equipment drawers', () => {
    for (const item of ITEMS_DATA) {
      const svg = getItemIconSvg(item.id, item.stackable ? 250 : 1);
      expect(svg, `Missing SVG icon for ${item.id}`).toContain('<svg');
      expect(svg, `Unclosed SVG icon for ${item.id}`).toContain('</svg>');
    }
    for (const slot of EQUIPMENT_SLOTS) {
      expect(getEmptyEquipSlotIconSvg(slot)).toContain('<svg');
    }

    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    addItem(engine.state.inventory, 'bronze_scimitar', 1);
    addItem(engine.state.inventory, 'maple_logs', 1);
    addItem(engine.state.inventory, 'attack_potion', 1);
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    // Backpack tab: every occupied .inv-slot renders an <svg> icon
    (root.querySelector('button[data-tab="inventory"]') as HTMLButtonElement).click();
    const occupiedInv = Array.from(root.querySelectorAll('.inv-slot:not(.empty)'));
    expect(occupiedInv.length).toBeGreaterThanOrEqual(4);
    for (const slotEl of occupiedInv) {
      expect(slotEl.querySelector('svg')).not.toBeNull();
    }

    // Equipment tab: every .equip-slot renders an <svg> icon (filled item or empty silhouette)
    (root.querySelector('button[data-tab="equipment"]') as HTMLButtonElement).click();
    const equipSlots = Array.from(root.querySelectorAll('.equip-slot'));
    expect(equipSlots.length).toBe(8);
    for (const eqEl of equipSlots) {
      expect(eqEl.querySelector('svg')).not.toBeNull();
    }

    hud.dispose();
    root.remove();
  });
});
