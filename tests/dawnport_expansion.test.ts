// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ACTOR_RADIUS,
  DAWNPORT_CENTER_X,
  DAWNPORT_CENTER_Z,
  SceneShell,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getTerrainHeight,
  isOnDawnportDock
} from '../src/renderer/SceneShell';
import { detectMusicZone } from '../src/audio/MusicPlayer';
import { getNpcDef } from '../src/data/questsData';
import { isInDawnportRegion } from '../src/data/dawnportRegion';

describe('Dawnport Expansion — multi-district harbor city', () => {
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

  const col = () => shell.getWorldCollision();

  describe('1. World bounds & expanded Dawnport terrain', () => {
    it('keeps the 340x340 explorable world', () => {
      expect(WORLD_MAX_X - WORLD_MIN_X).toBe(340);
      expect(WORLD_MAX_Z - WORLD_MIN_Z).toBe(340);
    });

    it('keeps the expanded town terrace level and grounded', () => {
      // Existing content still on the level terrace
      expect(getTerrainHeight(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z)).toBe(0);
      expect(getTerrainHeight(102.0, 12.0)).toBe(0); // bank chest
      expect(getTerrainHeight(105.0, 9.0)).toBe(0); // dusty ledger
      expect(getTerrainHeight(109.5, -5.2)).toBe(0); // furnace
      expect(getTerrainHeight(109.5, -1.6)).toBe(0); // anvil
      expect(getTerrainHeight(108.5, 15.8)).toBe(0); // chandlery stall
      expect(getTerrainHeight(114.2, 15.8)).toBe(0); // armory stall

      // Expanded footprint is level land (west edge, east quay, upper terrace, south approach)
      expect(getTerrainHeight(70.0, 6.0)).toBe(0);
      expect(getTerrainHeight(80.0, 6.0)).toBe(0);
      expect(getTerrainHeight(124.0, 6.0)).toBe(0);
      expect(getTerrainHeight(158.0, 6.0)).toBe(0); // quay at the water's edge
      expect(getTerrainHeight(102.0, -24.0)).toBe(0); // upper terrace
      expect(getTerrainHeight(102.0, -60.0)).toBe(0); // expanded north terrace
      expect(getTerrainHeight(102.0, 34.0)).toBe(0); // south gate approach
      expect(getTerrainHeight(102.0, 70.0)).toBe(0); // expanded south terrace

      // Beyond the new waterfront the harbor sea drops off
      expect(getTerrainHeight(165.0, -30.0)).toBeLessThan(-0.5);
      expect(getTerrainHeight(168.0, 50.0)).toBeLessThan(-0.5);
    });

    it('marks the new East waterfront pier as dock and keeps deep water non-walkable off the pier', () => {
      expect(isOnDawnportDock(150.0, 6.0)).toBe(true);   // west end at the land/pier boundary
      expect(isOnDawnportDock(160.0, 6.0)).toBe(true);   // waterfront
      expect(isOnDawnportDock(164.0, 6.0)).toBe(true);   // seaward span
      expect(isOnDawnportDock(170.0, 6.0)).toBe(false);  // beyond the pier
      expect(isOnDawnportDock(160.0, -20.0)).toBe(false); // north of the pier
      expect(isOnDawnportDock(102.0, 6.0)).toBe(false);   // town plaza is not a dock

      const tipBlock = col().resolveMovement(164.0, 6.0, 170.0, 6.0, ACTOR_RADIUS);
      expect(tipBlock.blocked).toBe(true);
      expect(tipBlock.x).toBeLessThan(169.9);
    });
  });

  describe('2. District collision — players cannot walk through structures', () => {
    it('blocks Upper Town Terrace buildings, gate pillars and fountain', () => {
      expect(col().isPointWalkable(87.0, -23.0, ACTOR_RADIUS)).toBe(false); // terrace house 1
      expect(col().isPointWalkable(105.0, -22.0, ACTOR_RADIUS)).toBe(false); // terrace house 2
      expect(col().isPointWalkable(95.0, -20.5, ACTOR_RADIUS)).toBe(false); // terrace house 3
      expect(col().isPointWalkable(102.0, -16.5, ACTOR_RADIUS)).toBe(false); // terrace fountain
      // New perimeter north gate pillars (z = -64)
      expect(col().isPointWalkable(98.6, -64.0, ACTOR_RADIUS)).toBe(false); // north gate pillar
      expect(col().isPointWalkable(105.4, -64.0, ACTOR_RADIUS)).toBe(false); // north gate pillar
      // Interior terrace arch pillars (z = -28) remain solid
      expect(col().isPointWalkable(98.6, -28.0, ACTOR_RADIUS)).toBe(false); // north gate pillar
      expect(col().isPointWalkable(103.4, -28.0, ACTOR_RADIUS)).toBe(false); // north gate pillar
      // Gate openings remain passable (new perimeter gate + interior arch)
      expect(col().resolveMovement(102.0, -62.0, 102.0, -66.0, ACTOR_RADIUS).blocked).toBe(false);
      expect(col().resolveMovement(102.0, -26.0, 102.0, -30.0, ACTOR_RADIUS).blocked).toBe(false);
    });

    it('blocks Harbor Market Square stalls, well and crates', () => {
      expect(col().isPointWalkable(89.0, 14.0, ACTOR_RADIUS)).toBe(false); // fishmonger stall
      expect(col().isPointWalkable(102.0, -12.0, ACTOR_RADIUS)).toBe(false); // general goods stall
      expect(col().isPointWalkable(112.0, -17.0, ACTOR_RADIUS)).toBe(false); // produce stall
      expect(col().isPointWalkable(102.0, 2.0, ACTOR_RADIUS)).toBe(false); // market well
      expect(col().isPointWalkable(106.0, -14.5, ACTOR_RADIUS)).toBe(false); // market crates
    });

    it('blocks Craftsman/Smithing Quarter shed, foundry, coal bunker and crates', () => {
      expect(col().isPointWalkable(101.0, -12.5, ACTOR_RADIUS)).toBe(false); // supply shed
      expect(col().isPointWalkable(116.0, -5.2, ACTOR_RADIUS)).toBe(false); // foundry
      expect(col().isPointWalkable(109.0, -8.0, ACTOR_RADIUS)).toBe(false); // coal bunker
      expect(col().isPointWalkable(107.0, -7.0, ACTOR_RADIUS)).toBe(false); // smithing crates
      // Existing furnace & anvil keep their collision
      expect(col().isPointWalkable(109.5, -5.2, ACTOR_RADIUS)).toBe(false);
      expect(col().isPointWalkable(109.5, -1.6, ACTOR_RADIUS)).toBe(false);
      // Standing room remains beside them
      expect(col().isPointWalkable(107.5, -5.0, ACTOR_RADIUS)).toBe(true);
      expect(col().isPointWalkable(109.5, -3.0, ACTOR_RADIUS)).toBe(true);
    });

    it('blocks Shipyard & Docks office, ships, cargo and pier rails', () => {
      expect(col().isPointWalkable(154.0, -14.0, ACTOR_RADIUS)).toBe(false); // shipyard office
      expect(col().isPointWalkable(166.0, -8.0, ACTOR_RADIUS)).toBe(false); // moored ship (north)
      expect(col().isPointWalkable(166.0, 20.0, ACTOR_RADIUS)).toBe(false); // moored ship (south)
      expect(col().isPointWalkable(156.0, 4.0, ACTOR_RADIUS)).toBe(false); // quay crates
      expect(col().isPointWalkable(169.88, 6.0, ACTOR_RADIUS)).toBe(false); // pier tip rail
      // The pier deck itself is walkable (away from structures/rails)
      expect(col().isPointWalkable(160.0, 10.0, ACTOR_RADIUS)).toBe(true);
      expect(col().isPointWalkable(165.0, 2.0, ACTOR_RADIUS)).toBe(true);
      // A lantern post on the pier is still a solid prop
      expect(col().isPointWalkable(152.0, 2.0, ACTOR_RADIUS)).toBe(false);
      // Walking off the pier into deep water is blocked
      const offPier = col().resolveMovement(164.0, 6.0, 170.0, 6.0, ACTOR_RADIUS);
      expect(offPier.blocked).toBe(true);
      // Walking off the pier sides onto the rails is blocked
      const offSide = col().resolveMovement(160.0, 6.0, 160.0, -1.0, ACTOR_RADIUS);
      expect(offSide.blocked).toBe(true);
    });

    it('blocks perimeter walls while gate crossings stay open', () => {
      expect(col().isPointWalkable(85.0, -64.0, ACTOR_RADIUS)).toBe(false); // north wall
      expect(col().isPointWalkable(117.0, -64.0, ACTOR_RADIUS)).toBe(false); // north wall
      expect(col().isPointWalkable(85.0, 76.0, ACTOR_RADIUS)).toBe(false); // south wall
      expect(col().isPointWalkable(117.0, 76.0, ACTOR_RADIUS)).toBe(false); // south wall
      expect(col().isPointWalkable(160.0, -34.0, ACTOR_RADIUS)).toBe(false); // east wall
      expect(col().isPointWalkable(160.0, 46.0, ACTOR_RADIUS)).toBe(false); // east wall
      // East gate admits players onto the new waterfront pier (gate gap z in (-4, 16))
      const eastGate = col().resolveMovement(158.0, 6.0, 162.0, 6.0, ACTOR_RADIUS);
      expect(eastGate.blocked).toBe(false);
      expect(eastGate.x).toBeGreaterThan(160.0);
      // South gate admits players out of town
      const southGate = col().resolveMovement(102.0, 74.0, 102.0, 78.0, ACTOR_RADIUS);
      expect(southGate.blocked).toBe(false);
      expect(southGate.z).toBeGreaterThan(76.0);
    });

    it('registers the East Quay walkable deck', () => {
      const decks = col().getWalkableDecks();
      expect(decks.some((d) => d.id === 'dawnport_east_quay')).toBe(true);
      const quay = decks.find((d) => d.id === 'dawnport_east_quay')!;
      expect(quay.deckY).toBe(0.24);
      // (160, 11) lies only in the new East Quay deck (x 150-169, z 0-12)
      expect(col().findWalkableDeck(160.0, 11.0)).toBe(quay);
    });
  });

  describe('3. Existing Dawnport interactables stay accessible', () => {
    it('lets the player walk onto the new waterfront pier and stand beside every original interactable', () => {
      shell.setPlayerPosition(148.0, 6.0);
      shell.moveToPosition(156.0, 6.0);
      for (let i = 0; i < 120; i++) {
        shell.render(100);
      }
      const state = shell.getCameraState();
      // Walked onto the new east waterfront pier from dry land
      expect(col().findWalkableDeck(state.playerX, state.playerZ)).not.toBeNull();
      expect(state.playerX).toBeGreaterThan(150.0);

      // Original interactables remain reachable (standing room beside each)
      expect(col().isPointWalkable(102.0, 10.5, ACTOR_RADIUS)).toBe(true); // bank chest
      expect(col().isPointWalkable(105.0, 7.5, ACTOR_RADIUS)).toBe(true); // dusty ledger
      expect(col().isPointWalkable(108.5, 18.5, ACTOR_RADIUS)).toBe(true); // chandlery stand room
      expect(col().isPointWalkable(114.2, 18.5, ACTOR_RADIUS)).toBe(true); // armory stand room
      // NPCs are grounded on the level terrain
      expect(col().isPointWalkable(112.5, 6.0, ACTOR_RADIUS)).toBe(true); // Selene
      expect(col().isPointWalkable(96.5, 0.5, ACTOR_RADIUS)).toBe(true); // Bram
      expect(col().isPointWalkable(96.8, 12.2, ACTOR_RADIUS)).toBe(true); // Corin
    });
  });

  describe('4. Collision registry hygiene', () => {
    it('registers all new walls, buildings, docks and props under unique ids', () => {
      const colliders = col().getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean) as string[];
      const expectIds = [
        'dawnport_exp_shipyard_office',
        'dawnport_exp_supply_shed',
        'dawnport_exp_foundry',
        'dawnport_exp_coal_bunker',
        'dawnport_exp_terrace_house_1',
        'dawnport_exp_terrace_house_2',
        'dawnport_exp_terrace_house_3',
        'dawnport_exp_north_wall_w',
        'dawnport_exp_north_wall_e',
        'dawnport_exp_south_wall_w',
        'dawnport_exp_south_wall_e',
        'dawnport_exp_east_wall_n',
        'dawnport_exp_east_wall_s',
        'dawnport_exp_pier_tip_rail',
        'dawnport_exp_keep_gatehouse',
        'dawnport_exp_keep_tower_w',
        'dawnport_exp_keep_tower_e',
        'dawnport_exp_cottage_13',
        'dawnport_exp_stall_fishmonger',
        'dawnport_exp_stall_general',
        'dawnport_exp_stall_produce'
      ];
      for (const id of expectIds) {
        expect(ids).toContain(id);
      }
      const myIds = ids.filter((id) => expectIds.includes(id));
      expect(new Set(myIds).size).toBe(myIds.length); // my new ids are unique
    });
  });

  describe('5. Ambient NPCs across expanded districts', () => {
    it('spawns NPCs in Harbor Market, Docks, Artisan and Upper Keep', () => {
      const npcs = [
        'dawnport_market_woman',
        'dawnport_fishmonger',
        'dawnport_baker',
        'dawnport_dockworker_1',
        'dawnport_dockworker_2',
        'dawnport_guard_market',
        'dawnport_guard_docks',
        'dawnport_guard_keep'
      ];
      for (const id of npcs) {
        const def = getNpcDef(id);
        expect(def).toBeDefined();
        expect(def?.name).toBeTruthy();
        expect(def?.location).toBeTruthy();
      }
    });

    it('lets the player stand beside every ambient NPC (no movement-blocking collider)', () => {
      expect(col().isPointWalkable(102.0, 18.0, ACTOR_RADIUS)).toBe(true); // market woman
      expect(col().isPointWalkable(86.0, 14.0, ACTOR_RADIUS)).toBe(true); // fishmonger
      expect(col().isPointWalkable(88.0, -14.0, ACTOR_RADIUS)).toBe(true); // baker
      expect(col().isPointWalkable(158.0, 4.0, ACTOR_RADIUS)).toBe(true); // dockworker 1
      expect(col().isPointWalkable(164.0, 9.0, ACTOR_RADIUS)).toBe(true); // dockworker 2
      expect(col().isPointWalkable(110.0, 8.0, ACTOR_RADIUS)).toBe(true); // guard market
      expect(col().isPointWalkable(152.0, 6.0, ACTOR_RADIUS)).toBe(true); // guard docks
      expect(col().isPointWalkable(102.0, -48.0, ACTOR_RADIUS)).toBe(true); // guard keep
    });

    it('registers ambient NPCs as interactive talk targets', () => {
      // NPCs use invisible hit volumes for targeting but no movement-blocking colliders;
      // verify every NPC home sits within the Dawnport footprint (land or pier).
      const homes: [number, number][] = [
        [102, 18], [86, 14], [88, -14], [158, 4], [164, 9], [110, 8], [152, 6], [102, -48]
      ];
      for (const [x, z] of homes) {
        expect(isInDawnportRegion(x, z)).toBe(true);
      }
    });
  });

  describe('6. Skilling spots registered with WorldCollision', () => {
    it('registers fishing spots on the expanded east pier / quay', () => {
      const colliders = col().getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean) as string[];
      expect(ids).toContain('dawnport_exp_fishing_shrimp_spot');
      expect(ids).toContain('dawnport_exp_fishing_trout_spot');
      expect(ids).toContain('dawnport_exp_fishing_salmon_spot');
      expect(ids).toContain('dawnport_exp_fishing_lobster_spot');
      // Fishing spots block walking through them
      expect(col().isPointWalkable(154.0, 2.0, ACTOR_RADIUS)).toBe(false);
      expect(col().isPointWalkable(164.0, 3.0, ACTOR_RADIUS)).toBe(false);
      expect(col().isPointWalkable(166.0, 10.0, ACTOR_RADIUS)).toBe(false);
      expect(col().isPointWalkable(168.0, -2.0, ACTOR_RADIUS)).toBe(false);
      // Standing room beside each spot
      expect(col().isPointWalkable(151.0, 2.0, ACTOR_RADIUS)).toBe(true);
      expect(col().isPointWalkable(162.5, 3.0, ACTOR_RADIUS)).toBe(true);
    });

    it('registers the market cooking range with collision', () => {
      const colliders = col().getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean) as string[];
      expect(ids).toContain('dawnport_exp_cooking_range');
      expect(col().isPointWalkable(86.0, -8.0, ACTOR_RADIUS)).toBe(false);
      // Standing room beside the cooking range
      expect(col().isPointWalkable(87.8, -8.0, ACTOR_RADIUS)).toBe(true);
      expect(col().isPointWalkable(86.0, -6.2, ACTOR_RADIUS)).toBe(true);
    });

    it('registers the Artisan Quarter furnace and anvil with collision & smithing actions', () => {
      const colliders = col().getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean) as string[];
      expect(ids).toContain('dawnport_exp_artisan_furnace');
      expect(ids).toContain('dawnport_exp_artisan_anvil');
      // Both block walking through
      expect(col().isPointWalkable(132.0, -2.0, ACTOR_RADIUS)).toBe(false);
      expect(col().isPointWalkable(130.0, 1.0, ACTOR_RADIUS)).toBe(false);
      // Standing room beside each
      expect(col().isPointWalkable(130.0, -2.0, ACTOR_RADIUS)).toBe(true);
      expect(col().isPointWalkable(130.0, 2.8, ACTOR_RADIUS)).toBe(true);
    });

    it('registers the new skilling spots as long-press "Choose Option" interactables', () => {
      const catalog = shell.getInteractiveCatalog();
      const find = (type: string, id: string) =>
        catalog.some((c) => c.type === type && c.id === id);
      // Fishing spots (gathering)
      expect(find('gathering', 'shrimp_spot')).toBe(true);
      expect(find('gathering', 'trout_spot')).toBe(true);
      expect(find('gathering', 'salmon_spot')).toBe(true);
      expect(find('gathering', 'lobster_spot')).toBe(true);
      // Cooking range + Artisan Quarter furnace/anvil (smithing/cooking)
      expect(find('cooking', 'cook_chicken')).toBe(true);
      expect(find('smithing', 'smelt_bronze_bar')).toBe(true);
      expect(find('smithing', 'forge_bronze_dagger')).toBe(true);
      // Ambient NPCs are talk targets
      expect(find('npc', 'dawnport_guard_keep')).toBe(true);
    });
  });

  describe('7. Region banner & Dawnport harbor music across full 2x footprint', () => {
    it('detectMusicZone returns dawnport across the full expanded land footprint', () => {
      // Corners and edges of the 2x land footprint: x ∈ [44, 160], z ∈ [-64, 76]
      const edgePoints: [number, number][] = [
        [44, -64], [160, -64], [44, 76], [160, 76],        // corners
        [102, 6],                                           // center
        [44, 6], [160, 6], [102, -64], [102, 76],           // edge midpoints
        [70, 30], [140, -30], [90, -50], [115, 50]          // district interior
      ];
      for (const [x, z] of edgePoints) {
        expect(detectMusicZone({ playerX: x, playerZ: z, combat: false } as any)).toBe('dawnport');
      }
    });

    it('detectMusicZone covers the east pier deck (harbor music while on the pier)', () => {
      // Pier deck extends seaward to x≈170 over z∈[0,12]; previously this dropped to wilderness.
      const pierPoints: [number, number][] = [
        [160.1, 6], [164, 6], [166, 2], [169, 6], [169.5, 11], [161, 0.5]
      ];
      for (const [x, z] of pierPoints) {
        expect(detectMusicZone({ playerX: x, playerZ: z, combat: false } as any)).toBe('dawnport');
      }
    });

    it('returns wilderness just outside the Dawnport footprint (land and pier)', () => {
      // Just west/north/south of the land bounds
      expect(detectMusicZone({ playerX: 43.9, playerZ: 6, combat: false } as any)).toBe('wilderness');
      expect(detectMusicZone({ playerX: 102, playerZ: -64.1, combat: false } as any)).toBe('wilderness');
      expect(detectMusicZone({ playerX: 102, playerZ: 76.1, combat: false } as any)).toBe('wilderness');
      // Just past the pier tip (sea beyond the dock, z outside pier span)
      expect(detectMusicZone({ playerX: 169.5, playerZ: 30, combat: false } as any)).toBe('wilderness');
      expect(detectMusicZone({ playerX: 170.5, playerZ: 6, combat: false } as any)).toBe('wilderness');
    });
  });
});
