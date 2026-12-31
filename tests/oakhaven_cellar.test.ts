// @vitest-environment jsdom
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildOakhavenCellar,
  isPointInCellar,
  CELLAR_OFFSET_X,
  CELLAR_OFFSET_Y,
  CELLAR_OFFSET_Z,
  CELLAR_BOUNDS,
  KEEP_TRAPDOOR_POS,
  KEEP_EXIT_POS,
  CELLAR_SPAWN_POS,
  CELLAR_LADDER_POS,
  type OakhavenCellarInstance
} from '../src/world/oakhavenCellar';
import { createProceduralTextures } from '../src/renderer/ProceduralTextures';
import { WorldCollisionSystem } from '../src/renderer/WorldCollision';
import { SceneShell, type SceneInteraction } from '../src/renderer/SceneShell';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem } from '../src/engine/items';
import { chooseDialogueOption, getDialogueView } from '../src/engine/quests';
import { createInitialGameState } from '../src/engine/state';
import { handleWorldInteraction } from '../src/ui/worldInteraction';

// Safe non-enumerable dispose shim for plain object materials if created during procedural prop generation
if (!(Object.prototype as any).dispose) {
  Object.defineProperty(Object.prototype, 'dispose', {
    value: function () {},
    enumerable: false,
    configurable: true,
    writable: true
  });
}

// Minimal DOM simulation for SceneShell testing
function ensureMockDom() {
  if (typeof globalThis.document === 'undefined' || !globalThis.document.createElement) {
    const createElement = (tag: string) => {
      const el: any = {
        tagName: tag.toUpperCase(),
        style: {},
        getContext: () => null,
        addEventListener: () => {},
        removeEventListener: () => {},
        appendChild: () => {},
        removeChild: () => {},
        remove: () => {},
        setAttribute: () => {},
        clientWidth: 800,
        clientHeight: 600,
        width: 800,
        height: 600
      };
      return el;
    };

    (globalThis as any).document = {
      createElement,
      body: {
        appendChild: () => {},
        removeChild: () => {}
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      visibilityState: 'visible'
    };
    (globalThis as any).window = globalThis;
    if (typeof (globalThis as any).window.addEventListener !== 'function') {
      (globalThis as any).window.addEventListener = () => {};
    }
    if (typeof (globalThis as any).window.removeEventListener !== 'function') {
      (globalThis as any).window.removeEventListener = () => {};
    }
    (globalThis as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

describe('Oakhaven Cellar — Underground Environment & Interactions', () => {
  describe('1. Isolated Coordinates & Bounds Constants', () => {
    it('defines isolated coordinate constants at (500, -18, 500)', () => {
      expect(CELLAR_OFFSET_X).toBe(500);
      expect(CELLAR_OFFSET_Y).toBe(-18);
      expect(CELLAR_OFFSET_Z).toBe(500);
      expect(CELLAR_BOUNDS).toEqual({
        minX: 490,
        maxX: 510,
        minZ: 491,
        maxZ: 509
      });
    });

    it('defines keep entrance trapdoor and exit positions', () => {
      expect(KEEP_TRAPDOOR_POS).toEqual({ x: -7.0, y: 0.0, z: 3.5 });
      expect(KEEP_EXIT_POS).toEqual({ x: -6.0, y: 0.0, z: 3.5 });
    });

    it('defines cellar spawn and ladder positions', () => {
      expect(CELLAR_SPAWN_POS).toEqual({ x: 500.0, y: -18.0, z: 494.0 });
      expect(CELLAR_LADDER_POS).toEqual({ x: 500.0, y: -18.0, z: 493.2 });
    });

    it('correctly validates coordinates with isPointInCellar', () => {
      // Points inside cellar bounds
      expect(isPointInCellar(500, 500)).toBe(true);
      expect(isPointInCellar(490, 491)).toBe(true);
      expect(isPointInCellar(510, 509)).toBe(true);
      expect(isPointInCellar(500, 494)).toBe(true);

      // Points outside cellar bounds
      expect(isPointInCellar(0, 0)).toBe(false);
      expect(isPointInCellar(-7, 3.5)).toBe(false);
      expect(isPointInCellar(489.9, 500)).toBe(false);
      expect(isPointInCellar(510.1, 500)).toBe(false);
      expect(isPointInCellar(500, 490.9)).toBe(false);
      expect(isPointInCellar(500, 509.1)).toBe(false);
    });
  });

  describe('2. buildOakhavenCellar Instantiation & Hierarchy', () => {
    let scene: THREE.Scene;
    let worldCollision: WorldCollisionSystem;
    let registeredInteractions: { object: THREE.Object3D; interaction: SceneInteraction }[];
    let cellar: OakhavenCellarInstance;

    beforeEach(() => {
      scene = new THREE.Scene();
      const textures = createProceduralTextures();
      worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });
      registeredInteractions = [];

      cellar = buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: (object, interaction) => {
          registeredInteractions.push({ object, interaction });
        }
      });
    });

    it('instantiates root cellar group and keep trapdoor group in the scene', () => {
      expect(cellar.group).toBeInstanceOf(THREE.Group);
      expect(cellar.group.name).toBe('oakhaven_cellar_root');
      expect(scene.children).toContain(cellar.group);

      expect(cellar.trapdoorGroup).toBeInstanceOf(THREE.Group);
      expect(cellar.trapdoorGroup.name).toBe('keep_cellar_trapdoor');
      expect(scene.children).toContain(cellar.trapdoorGroup);
      expect(cellar.trapdoorGroup.position.x).toBeCloseTo(KEEP_TRAPDOOR_POS.x);
      expect(cellar.trapdoorGroup.position.z).toBeCloseTo(KEEP_TRAPDOOR_POS.z);
    });

    it('instantiates 6 wall sconces with lights and flame meshes', () => {
      expect(cellar.sconces).toHaveLength(6);
      for (const sconce of cellar.sconces) {
        expect(sconce.group).toBeInstanceOf(THREE.Group);
        expect(sconce.light).toBeInstanceOf(THREE.PointLight);
        expect(sconce.flameMesh).toBeInstanceOf(THREE.Mesh);
        expect(sconce.baseIntensity).toBe(2.5);
        expect(typeof sconce.phase).toBe('number');
      }
    });

    it('instantiates 4 giant rats with monster rigs', () => {
      expect(cellar.rats).toHaveLength(4);
      const spawnIds = cellar.rats.map((r) => r.spawnId);
      expect(spawnIds).toEqual(['cellar_rat_1', 'cellar_rat_2', 'cellar_rat_3', 'cellar_rat_4']);

      for (const rat of cellar.rats) {
        expect(rat.rig).toBeDefined();
        expect(rat.rig.root).toBeInstanceOf(THREE.Group);
        expect(scene.children).toContain(rat.rig.root);
        expect(rat.homeX).toBeGreaterThanOrEqual(CELLAR_BOUNDS.minX);
        expect(rat.homeX).toBeLessThanOrEqual(CELLAR_BOUNDS.maxX);
        expect(rat.homeZ).toBeGreaterThanOrEqual(CELLAR_BOUNDS.minZ);
        expect(rat.homeZ).toBeLessThanOrEqual(CELLAR_BOUNDS.maxZ);
      }
    });

    it('instantiates cellarNavGrid covering cellar bounds', () => {
      expect(cellar.cellarNavGrid).toBeDefined();
      expect(cellar.cellarNavGrid.minX).toBe(490.0);
      expect(cellar.cellarNavGrid.maxX).toBe(510.0);
      expect(cellar.cellarNavGrid.minZ).toBe(491.0);
      expect(cellar.cellarNavGrid.maxZ).toBe(509.0);

      // Floor center is walkable
      expect(cellar.cellarNavGrid.isWalkable(500, 500)).toBe(true);

      // North wall and outer boundary are not walkable
      expect(cellar.cellarNavGrid.isWalkable(500, 491.6)).toBe(false);
      expect(cellar.cellarNavGrid.isWalkable(485, 500)).toBe(false);
    });
  });

  describe('3. World Collision Registration', () => {
    let scene: THREE.Scene;
    let worldCollision: WorldCollisionSystem;
    let cellar: OakhavenCellarInstance;

    beforeEach(() => {
      scene = new THREE.Scene();
      const textures = createProceduralTextures();
      worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });

      cellar = buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: () => {}
      });
    });

    afterEach(() => {
      cellar.dispose();
    });

    it('registers cellar_floor WalkableDeck at y = -18', () => {
      const decks = worldCollision.getWalkableDecks();
      const floorDeck = decks.find((d) => d.id === 'cellar_floor');
      expect(floorDeck).toBeDefined();
      expect(floorDeck!.deckY).toBe(-18.0);
      expect(floorDeck!.minX).toBeLessThanOrEqual(491.0);
      expect(floorDeck!.maxX).toBeGreaterThanOrEqual(509.0);
      expect(floorDeck!.minZ).toBeLessThanOrEqual(492.0);
      expect(floorDeck!.maxZ).toBeGreaterThanOrEqual(508.0);

      const foundDeck = worldCollision.findWalkableDeck(500, 500);
      expect(foundDeck).toBeDefined();
      expect(foundDeck!.deckY).toBe(-18.0);
    });

    it('registers perimeter walls in WorldCollision', () => {
      const colliders = worldCollision.getColliders();
      const wallIds = colliders.map((c) => c.id).filter(Boolean);

      expect(wallIds).toContain('cellar_wall_north');
      expect(wallIds).toContain('cellar_wall_south');
      expect(wallIds).toContain('cellar_wall_west');
      expect(wallIds).toContain('cellar_wall_east');
    });

    it('registers timber pillars in WorldCollision', () => {
      const colliders = worldCollision.getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean);

      expect(ids).toContain('cellar_pillar_nw');
      expect(ids).toContain('cellar_pillar_ne');
      expect(ids).toContain('cellar_pillar_sw');
      expect(ids).toContain('cellar_pillar_se');
    });

    it('registers props: shelves, wine rack, clutter, ladder, and trapdoor', () => {
      const colliders = worldCollision.getColliders();
      const ids = colliders.map((c) => c.id).filter(Boolean);

      expect(ids).toContain('cellar_trapdoor');
      expect(ids).toContain('cellar_provision_shelf');
      expect(ids).toContain('cellar_wine_rack');
      expect(ids).toContain('cellar_clutter_sw');
      expect(ids).toContain('cellar_clutter_se');
      expect(ids).toContain('cellar_clutter_nw');
      expect(ids).toContain('cellar_clutter_ne');
      expect(ids).toContain('cellar_ladder');
    });
  });

  describe('4. Sconce Flicker & Light Animation in update()', () => {
    it('modulates sconce light intensity and flame scale over time', () => {
      const scene = new THREE.Scene();
      const textures = createProceduralTextures();
      const worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });

      const cellar = buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: () => {}
      });

      cellar.update(0.05, 0.5);
      const intensityT1 = cellar.sconces.map((s) => s.light.intensity);
      const flameScaleYT1 = cellar.sconces.map((s) => s.flameMesh.scale.y);

      cellar.update(0.05, 1.8);
      const intensityT2 = cellar.sconces.map((s) => s.light.intensity);
      const flameScaleYT2 = cellar.sconces.map((s) => s.flameMesh.scale.y);

      // Verify intensities fluctuate over time
      const intensitiesChanged = intensityT1.some((val, idx) => Math.abs(val - intensityT2[idx]) > 0.01);
      expect(intensitiesChanged).toBe(true);

      // Verify flame scales fluctuate
      const scalesChanged = flameScaleYT1.some((val, idx) => Math.abs(val - flameScaleYT2[idx]) > 0.01);
      expect(scalesChanged).toBe(true);

      // Check bounds on light intensities
      for (const sconce of cellar.sconces) {
        expect(sconce.light.intensity).toBeGreaterThanOrEqual(1.6);
        expect(sconce.light.intensity).toBeLessThanOrEqual(3.8);
      }
    });
  });

  describe('5. Rat Wander AI & Bounds Clamping in update()', () => {
    it('keeps wandering rats within cellar bounds', () => {
      const scene = new THREE.Scene();
      const textures = createProceduralTextures();
      const worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });

      const cellar = buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: () => {}
      });

      // Force rats to trigger wander paths immediately
      for (const rat of cellar.rats) {
        rat.wanderCooldown = 0;
      }

      // Simulate 60 frames (6 seconds)
      let simTime = 0;
      for (let f = 0; f < 60; f++) {
        simTime += 0.1;
        cellar.update(0.1, simTime);

        for (const rat of cellar.rats) {
          expect(rat.curX).toBeGreaterThanOrEqual(CELLAR_BOUNDS.minX);
          expect(rat.curX).toBeLessThanOrEqual(CELLAR_BOUNDS.maxX);
          expect(rat.curZ).toBeGreaterThanOrEqual(CELLAR_BOUNDS.minZ);
          expect(rat.curZ).toBeLessThanOrEqual(CELLAR_BOUNDS.maxZ);
          expect(rat.rig.root.position.y).toBe(-18.0);
        }
      }
    });
  });

  describe('6. Interactive Objects Registration', () => {
    it('registers cellar_trapdoor, cellar_ladder, cellar_provision_shelf, cellar_wine_rack, and rat combat', () => {
      const scene = new THREE.Scene();
      const textures = createProceduralTextures();
      const worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });
      const registered: { object: THREE.Object3D; interaction: SceneInteraction }[] = [];

      buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: (object, interaction) => {
          registered.push({ object, interaction });
        }
      });

      const trapdoor = registered.find((r) => r.interaction.id === 'cellar_trapdoor');
      expect(trapdoor).toBeDefined();
      expect(trapdoor!.interaction.type).toBe('inspect');
      expect(trapdoor!.interaction.name).toBe('Cellar Trapdoor');

      const ladder = registered.find((r) => r.interaction.id === 'cellar_ladder');
      expect(ladder).toBeDefined();
      expect(ladder!.interaction.type).toBe('inspect');
      expect(ladder!.interaction.name).toBe('Cellar Ladder');

      const shelf = registered.find((r) => r.interaction.id === 'cellar_provision_shelf');
      expect(shelf).toBeDefined();
      expect(shelf!.interaction.type).toBe('inspect');
      expect(shelf!.interaction.name).toBe('Provision Shelf');

      const wineRack = registered.find((r) => r.interaction.id === 'cellar_wine_rack');
      expect(wineRack).toBeDefined();
      expect(wineRack!.interaction.type).toBe('inspect');
      expect(wineRack!.interaction.name).toBe('Wine Rack');

      const ratCombats = registered.filter(
        (r) => r.interaction.type === 'combat' && r.interaction.id === 'field_rat'
      );
      expect(ratCombats).toHaveLength(4);
      expect(ratCombats.map((r) => r.interaction.spawnId)).toEqual([
        'cellar_rat_1',
        'cellar_rat_2',
        'cellar_rat_3',
        'cellar_rat_4'
      ]);
    });
  });

  describe('7. World Interaction via handleWorldInteraction', () => {
    it('inspecting provision shelf yields cellar_provisions during Hearth quest step 2, and is idempotent', () => {
      const engine = new GameEngine();
      engine.state.characterCreated = true;

      let lastHint = '';
      const hudMock: any = {
        setStageHint: (msg: string) => {
          lastHint = msg;
        }
      };

      const shelfInteraction: SceneInteraction = {
        type: 'inspect',
        id: 'cellar_provision_shelf',
        name: 'Provision Shelf'
      };

      // Before quest step 2: gives default description hint
      handleWorldInteraction(engine, hudMock, shelfInteraction);
      expect(countItem(engine.state.inventory, 'cellar_provisions')).toBe(0);
      expect(lastHint).toContain('Provision Shelf');

      // Set quest to step 2
      engine.state.quests.hearth_of_oakhaven.status = 'in_progress';
      engine.state.quests.hearth_of_oakhaven.stepIndex = 2;

      // First inspect on step 2: grants cellar provisions
      handleWorldInteraction(engine, hudMock, shelfInteraction);
      expect(countItem(engine.state.inventory, 'cellar_provisions')).toBe(1);
      expect(lastHint).toContain('Salvaged Cellar Provisions');

      // Second inspect: already salvaged
      handleWorldInteraction(engine, hudMock, shelfInteraction);
      expect(countItem(engine.state.inventory, 'cellar_provisions')).toBe(1);
      expect(lastHint).toContain('already salvaged');
    });

    it('inspecting wine rack yields vintage_cellar_wine during Hearth quest step 2, and is idempotent', () => {
      const engine = new GameEngine();
      engine.state.characterCreated = true;

      let lastHint = '';
      const hudMock: any = {
        setStageHint: (msg: string) => {
          lastHint = msg;
        }
      };

      const wineInteraction: SceneInteraction = {
        type: 'inspect',
        id: 'cellar_wine_rack',
        name: 'Wine Rack'
      };

      // Before quest step 2: gives default description hint
      handleWorldInteraction(engine, hudMock, wineInteraction);
      expect(countItem(engine.state.inventory, 'vintage_cellar_wine')).toBe(0);
      expect(lastHint).toContain('Wine Rack');

      // Set quest to step 2
      engine.state.quests.hearth_of_oakhaven.status = 'in_progress';
      engine.state.quests.hearth_of_oakhaven.stepIndex = 2;

      // First inspect: grants vintage cellar wine
      handleWorldInteraction(engine, hudMock, wineInteraction);
      expect(countItem(engine.state.inventory, 'vintage_cellar_wine')).toBe(1);
      expect(lastHint).toContain('Vintage Cellar Wine');

      // Second inspect: already salvaged
      handleWorldInteraction(engine, hudMock, wineInteraction);
      expect(countItem(engine.state.inventory, 'vintage_cellar_wine')).toBe(1);
      expect(lastHint).toContain('Only empty cubbies and broken corks remain');
    });

    it('inspecting cellar trapdoor and ladder displays navigation hints', () => {
      const engine = new GameEngine();
      let lastHint = '';
      const hudMock: any = {
        setStageHint: (msg: string) => {
          lastHint = msg;
        }
      };

      handleWorldInteraction(engine, hudMock, {
        type: 'inspect',
        id: 'cellar_trapdoor',
        name: 'Cellar Trapdoor'
      });
      expect(lastHint).toContain('Cellar Trapdoor');

      handleWorldInteraction(engine, hudMock, {
        type: 'inspect',
        id: 'cellar_ladder',
        name: 'Cellar Ladder'
      });
      expect(lastHint).toContain('Cellar Ladder');
    });
  });

  describe('8. Hearth of Oakhaven Quest Step 2 Requirements', () => {
    it('requires both 2 rat kills and 1 cellar provision delivery to complete step 2', () => {
      const state = createInitialGameState();
      state.quests.hearth_of_oakhaven.status = 'in_progress';
      state.quests.hearth_of_oakhaven.stepIndex = 2;

      // Case 1: 0 rats, 0 provisions -> cannot turn in
      let view = getDialogueView(state, 'elara')!;
      expect(view.choices.some((c) => c.id === 'turnin_hearth_rats')).toBe(false);

      // Case 2: 2 rats, but NO cellar provisions -> cannot turn in
      state.killCounts.field_rat = 2;
      view = getDialogueView(state, 'elara')!;
      expect(view.choices.some((c) => c.id === 'turnin_hearth_rats')).toBe(false);

      // Case 3: 0 rats, but HAS cellar provisions -> cannot turn in
      state.killCounts.field_rat = 0;
      addItem(state.inventory, 'cellar_provisions', 1);
      view = getDialogueView(state, 'elara')!;
      expect(view.choices.some((c) => c.id === 'turnin_hearth_rats')).toBe(false);

      // Case 4: 2 rats AND HAS cellar provisions -> can turn in!
      state.killCounts.field_rat = 2;
      view = getDialogueView(state, 'elara')!;
      expect(view.choices.some((c) => c.id === 'turnin_hearth_rats')).toBe(true);

      // Turn in completes quest and consumes provisions
      const res = chooseDialogueOption(state, 'elara', view.node.id, 'turnin_hearth_rats');
      expect(res.ok).toBe(true);
      expect(state.quests.hearth_of_oakhaven.status).toBe('completed');
      expect(countItem(state.inventory, 'cellar_provisions')).toBe(0);
    });
  });

  describe('9. Clean Disposal', () => {
    it('removes cellar group, trapdoor group, and rat rigs from scene on dispose', () => {
      const scene = new THREE.Scene();
      const textures = createProceduralTextures();
      const worldCollision = new WorldCollisionSystem({
        minX: -170,
        maxX: 550,
        minZ: -170,
        maxZ: 550
      });

      const cellar = buildOakhavenCellar({
        scene,
        textures,
        worldCollision,
        registerInteractive: () => {}
      });

      expect(scene.children).toContain(cellar.group);
      expect(scene.children).toContain(cellar.trapdoorGroup);
      for (const rat of cellar.rats) {
        expect(scene.children).toContain(rat.rig.root);
      }

      cellar.dispose();

      expect(scene.children).not.toContain(cellar.group);
      expect(scene.children).not.toContain(cellar.trapdoorGroup);
      expect(cellar.rats).toHaveLength(0);
      expect(cellar.sconces).toHaveLength(0);
    });
  });

  describe('10. SceneShell Integration & Teleportation', () => {
    it('wires oakhavenCellar into SceneShell and supports teleportation and custom inspect labels', () => {
      ensureMockDom();
      const container = globalThis.document.createElement('div') as HTMLDivElement;
      const shell = new SceneShell(container);

      try {
        expect(shell.oakhavenCellar).toBeDefined();
        expect(shell.oakhavenCellar).not.toBeNull();
        expect(shell.oakhavenCellar?.sconces).toHaveLength(6);
        expect(shell.oakhavenCellar?.rats).toHaveLength(4);

        // Test teleport to cellar
        let lastHover = '';
        shell.onHoverChange = (msg) => {
          if (msg) lastHover = msg;
        };

        shell.teleportToCellar();
        const cellarPose = shell.getPlayerPose();
        expect(cellarPose.x).toBeCloseTo(CELLAR_SPAWN_POS.x);
        expect(cellarPose.y).toBeCloseTo(CELLAR_SPAWN_POS.y);
        expect(cellarPose.z).toBeCloseTo(CELLAR_SPAWN_POS.z);
        expect(isPointInCellar(cellarPose.x, cellarPose.z)).toBe(true);
        expect(lastHover).toContain('descend into the cool, dark Oakhaven Cellar');

        // Test teleport back to overworld
        shell.teleportToOverworld();
        const overworldPose = shell.getPlayerPose();
        expect(overworldPose.x).toBeCloseTo(KEEP_EXIT_POS.x);
        expect(overworldPose.y).toBeCloseTo(KEEP_EXIT_POS.y);
        expect(overworldPose.z).toBeCloseTo(KEEP_EXIT_POS.z);
        expect(isPointInCellar(overworldPose.x, overworldPose.z)).toBe(false);
        expect(lastHover).toContain('climb back up into Oakhaven Keep');

        // Test context menu actions for cellar inspect interactions
        const trapdoorActions = (shell as any).buildActionForInteraction(
          { type: 'inspect', id: 'cellar_trapdoor', name: 'Cellar Trapdoor' },
          new THREE.Vector3(-7, 0, 3.5)
        );
        expect(trapdoorActions).toHaveLength(1);
        expect(trapdoorActions[0].label).toBe('Enter Cellar');

        const ladderActions = (shell as any).buildActionForInteraction(
          { type: 'inspect', id: 'cellar_ladder', name: 'Cellar Ladder' },
          new THREE.Vector3(500, -18, 493.2)
        );
        const ladderLabels = ladderActions.map((a: any) => a.label);
        expect(ladderLabels).toContain('Climb-up');
        expect(ladderLabels).toContain('Exit Cellar');
        expect(ladderLabels).toContain('Examine Cellar Ladder');

        const shelfActions = (shell as any).buildActionForInteraction(
          { type: 'inspect', id: 'cellar_provision_shelf', name: 'Provision Shelf' },
          new THREE.Vector3(491.9, -18, 497)
        );
        expect(shelfActions).toHaveLength(1);
        expect(shelfActions[0].label).toBe('Search Provision Shelf');

        const wineActions = (shell as any).buildActionForInteraction(
          { type: 'inspect', id: 'cellar_wine_rack', name: 'Wine Rack' },
          new THREE.Vector3(508.1, -18, 497)
        );
        expect(wineActions).toHaveLength(1);
        expect(wineActions[0].label).toBe('Search Wine Rack');

        const genericActions = (shell as any).buildActionForInteraction(
          { type: 'inspect', id: 'wooden_bench', name: 'Wooden Bench' },
          new THREE.Vector3(0, 0, 0)
        );
        expect(genericActions).toHaveLength(1);
        expect(genericActions[0].label).toBe('Examine Wooden Bench');

        // Test render frame with cellar update
        expect(() => shell.render(16)).not.toThrow();
      } finally {
        shell.dispose();
        expect(shell.oakhavenCellar).toBeNull();
      }
    });

    it('frames the cellar camera inside walls, below ceiling, looking toward +Z, and keeps zoom clamped', () => {
      ensureMockDom();
      const container = globalThis.document.createElement('div') as HTMLDivElement;
      const shell = new SceneShell(container);

      try {
        shell.setZoomDistance(10.2, true);
        const overworldDist = shell.getCameraState().distance;

        shell.teleportToCellar();
        const cam = shell.camera.position;
        const camState = shell.getCameraState();
        const forward = new THREE.Vector3();
        shell.camera.getWorldDirection(forward);

        // Camera strictly inside cellar walls and below ceiling/beams
        expect(cam.x).toBeGreaterThan(491.3);
        expect(cam.x).toBeLessThan(508.7);
        expect(cam.z).toBeGreaterThan(492.3);
        expect(cam.z).toBeLessThan(507.7);
        expect(cam.y).toBeGreaterThan(-17.5);
        expect(cam.y).toBeLessThan(-13.9);
        expect(camState.distance).toBeLessThanOrEqual(4.4);
        expect(forward.z).toBeGreaterThan(0);

        // Exit Ladder mid-height is in front of the entry camera
        const toLadder = new THREE.Vector3(500.0, -16.5, 493.2).sub(cam);
        expect(toLadder.dot(forward)).toBeGreaterThan(0);

        // Zooming far out stays clamped inside cellar walls and below ceiling
        shell.setZoomDistance(14, true);
        const zoomedState = shell.getCameraState();
        expect(zoomedState.distance).toBeLessThanOrEqual(4.4);
        expect(shell.camera.position.x).toBeGreaterThan(491.3);
        expect(shell.camera.position.x).toBeLessThan(508.7);
        expect(shell.camera.position.z).toBeGreaterThan(492.3);
        expect(shell.camera.position.z).toBeLessThan(507.7);
        expect(shell.camera.position.y).toBeGreaterThan(-17.5);
        expect(shell.camera.position.y).toBeLessThan(-13.9);

        // Exiting restores previous overworld camera distance
        shell.teleportToOverworld();
        expect(shell.getCameraState().distance).toBeCloseTo(overworldDist, 3);

        // Placing player directly inside cellar via setPlayerPosition (save load) also frames inside
        shell.setPlayerPosition(CELLAR_SPAWN_POS.x, CELLAR_SPAWN_POS.z, 0);
        expect(shell.getCameraState().distance).toBeLessThanOrEqual(4.4);
        expect(shell.camera.position.y).toBeLessThan(-13.9);
        expect(shell.camera.position.z).toBeGreaterThan(492.3);
        expect(shell.camera.position.z).toBeLessThan(507.7);
      } finally {
        shell.dispose();
      }
    });

    it('culls cellar ceiling rafters when camera rises above -13.8 and uses FrontSide ceiling geometry', () => {
      ensureMockDom();
      const container = globalThis.document.createElement('div') as HTMLDivElement;
      const shell = new SceneShell(container);

      try {
        shell.teleportToCellar();
        const rafters = shell.oakhavenCellar!.group.getObjectByName('cellar_ceiling_rafters');
        expect(rafters).toBeDefined();
        expect(rafters!.visible).toBe(true);

        // Any mesh inside ceiling rafters should use FrontSide (open-top culling from above)
        rafters!.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              expect(mat.side).toBe(THREE.FrontSide);
            }
          }
        });

        // Simulate camera above ceiling plane (-13.8)
        shell.camera.position.y = -13.5;
        (shell as any).syncCellarCeilingCulling();
        expect(rafters!.visible).toBe(false);

        // Simulate camera back inside cellar
        shell.camera.position.y = -16.0;
        (shell as any).syncCellarCeilingCulling();
        expect(rafters!.visible).toBe(true);
      } finally {
        shell.dispose();
      }
    });

    it('returns player to KEEP_EXIT_POS and restores overworld camera via single-tap and long-press ladder actions', () => {
      ensureMockDom();
      const container = globalThis.document.createElement('div') as HTMLDivElement;
      const shell = new SceneShell(container);

      try {
        const ladderInteraction: SceneInteraction = {
          type: 'inspect',
          id: 'cellar_ladder',
          name: 'Cellar Ladder'
        };
        const ladderPoint = new THREE.Vector3(
          CELLAR_LADDER_POS.x,
          CELLAR_LADDER_POS.y,
          CELLAR_LADDER_POS.z
        );

        shell.setZoomDistance(9.8, true);
        const initialDist = shell.getCameraState().distance;

        // 1. Single-tap via triggerInteraction
        shell.teleportToCellar();
        expect(isPointInCellar(shell.getPlayerPose().x, shell.getPlayerPose().z)).toBe(true);
        (shell as any).triggerInteraction(ladderInteraction, ladderPoint);
        let pose = shell.getPlayerPose();
        expect(pose.x).toBeCloseTo(KEEP_EXIT_POS.x);
        expect(pose.y).toBeCloseTo(KEEP_EXIT_POS.y);
        expect(pose.z).toBeCloseTo(KEEP_EXIT_POS.z);
        expect(shell.getCameraState().distance).toBeCloseTo(initialDist, 3);

        // 2. Long-press 'Climb-up' action
        shell.teleportToCellar();
        const actionsA = (shell as any).buildActionForInteraction(ladderInteraction, ladderPoint);
        const climbUp = actionsA.find((a: any) => a.label === 'Climb-up');
        expect(climbUp).toBeDefined();
        climbUp.action();
        pose = shell.getPlayerPose();
        expect(pose.x).toBeCloseTo(KEEP_EXIT_POS.x);
        expect(pose.y).toBeCloseTo(KEEP_EXIT_POS.y);
        expect(pose.z).toBeCloseTo(KEEP_EXIT_POS.z);
        expect(shell.getCameraState().distance).toBeCloseTo(initialDist, 3);

        // 3. Long-press 'Exit Cellar' action
        shell.teleportToCellar();
        const actionsB = (shell as any).buildActionForInteraction(ladderInteraction, ladderPoint);
        const exitCellar = actionsB.find((a: any) => a.label === 'Exit Cellar');
        expect(exitCellar).toBeDefined();
        exitCellar.action();
        pose = shell.getPlayerPose();
        expect(pose.x).toBeCloseTo(KEEP_EXIT_POS.x);
        expect(pose.y).toBeCloseTo(KEEP_EXIT_POS.y);
        expect(pose.z).toBeCloseTo(KEEP_EXIT_POS.z);
        expect(shell.getCameraState().distance).toBeCloseTo(initialDist, 3);

        // 4. Distant ladder click routes to walkable CELLAR_SPAWN_POS instead of behind the wall
        shell.setPlayerPosition(500, 504, Math.PI);
        (shell as any).triggerInteraction(ladderInteraction, new THREE.Vector3(500, -15.5, 492.0));
        expect((shell as any).isPlayerWalking).toBe(true);
        const destRing = (shell as any).destRing as THREE.Mesh;
        expect(destRing.position.y).toBeCloseTo(CELLAR_OFFSET_Y + 0.05, 3);

        // 5. Cellar rat targeting places targetRing on the cellar floor (y = -17.95)
        const rat = shell.oakhavenCellar!.rats[0];
        (shell as any).triggerInteraction(
          { type: 'combat', id: 'field_rat', spawnId: rat.spawnId, name: 'Giant Rat' },
          new THREE.Vector3(rat.curX, CELLAR_OFFSET_Y + 0.3, rat.curZ)
        );
        const targetRing = (shell as any).targetRing as THREE.Group;
        expect(targetRing.visible).toBe(true);
        expect(targetRing.position.y).toBeCloseTo(CELLAR_OFFSET_Y + 0.05, 3);
      } finally {
        shell.dispose();
      }
    });
  });
});
