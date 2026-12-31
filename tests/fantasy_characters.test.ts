// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { getEnemyDef } from '../src/data/enemiesData';
import { createEmptyEquipment } from '../src/engine/equipment';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import { HairStyle } from '../src/engine/types';
import {
  applyPlayerAppearance,
  syncPlayerEquipmentMeshes
} from '../src/renderer/ActorModels';
import {
  ProceduralTextureLibrary,
  createProceduralTextures
} from '../src/renderer/ProceduralTextures';
import { SceneShell } from '../src/renderer/SceneShell';
import { HudController } from '../src/ui/HudController';
import {
  animateSculptedMonster,
  animateSculptedNpc,
  animateSculptedPlayer,
  createSculptedEnt,
  createSculptedMonster,
  createSculptedNpc,
  createSculptedPlayer
} from '../src/world/fantasyCharacters';

function countVertices(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry.attributes.position) {
      total += obj.geometry.attributes.position.count;
    }
  });
  return total;
}

function collectParts(root: THREE.Object3D): Set<string> {
  const parts = new Set<string>();
  root.traverse((obj) => {
    if (typeof obj.userData.charPart === 'string') {
      parts.add(obj.userData.charPart);
    }
  });
  return parts;
}

function assertAllFinite(root: THREE.Object3D): void {
  root.traverse((obj) => {
    expect(Number.isFinite(obj.position.x)).toBe(true);
    expect(Number.isFinite(obj.position.y)).toBe(true);
    expect(Number.isFinite(obj.position.z)).toBe(true);
    expect(Number.isFinite(obj.rotation.x)).toBe(true);
    expect(Number.isFinite(obj.rotation.y)).toBe(true);
    expect(Number.isFinite(obj.rotation.z)).toBe(true);
    expect(Number.isFinite(obj.scale.x)).toBe(true);
    expect(Number.isFinite(obj.scale.y)).toBe(true);
    expect(Number.isFinite(obj.scale.z)).toBe(true);
  });
}

function assertValidContactShadow(root: THREE.Object3D): void {
  const shadow = root.getObjectByName('contactShadow') as THREE.Mesh;
  expect(shadow).toBeInstanceOf(THREE.Mesh);
  expect(shadow.userData.isContactShadow).toBe(true);
  expect(shadow.castShadow).toBe(false);
  expect(shadow.receiveShadow).toBe(false);
}

describe('Phase 3: Stylized Fantasy Characters, NPCs & Creatures', () => {
  let getContextSpy: { mockRestore: () => void } | null = null;
  let textures: ProceduralTextureLibrary;

  beforeAll(() => {
    if (typeof HTMLCanvasElement !== 'undefined') {
      getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    }
    textures = createProceduralTextures();
  });

  afterAll(() => {
    textures.dispose();
    getContextSpy?.mockRestore();
  });

  it('builds sculpted hero player with anatomy tags, empty sockets, Twilight shader, gender proportions, and smooth animations', () => {
    const rig = createSculptedPlayer(textures);
    expect(rig.root.userData.charArchetype).toBe('player');
    expect(countVertices(rig.root)).toBeGreaterThan(3000);
    assertValidContactShadow(rig.root);

    const parts = collectParts(rig.root);
    for (const req of [
      'sculptedTorso',
      'waistBelt',
      'beltBuckle',
      'sashPouch',
      'tabard',
      'pauldron',
      'cuffedBoot',
      'sculptedHead'
    ]) {
      expect(parts.has(req), `Missing player anatomy part: ${req}`).toBe(true);
    }

    // All 6 sockets exist and start empty
    for (const socketName of [
      'rightHandSocket',
      'leftHandSocket',
      'headSocket',
      'torsoSocket',
      'legsSocket',
      'capeSocket'
    ]) {
      expect(rig.root.getObjectByName(socketName)).toBeInstanceOf(THREE.Group);
    }
    syncPlayerEquipmentMeshes(rig, createEmptyEquipment());
    expect(rig.swordGroup.children.length).toBe(0);
    expect(rig.bowGroup.children.length).toBe(0);
    expect(rig.staffGroup.children.length).toBe(0);
    expect(rig.shieldGroup.children.length).toBe(0);
    expect(rig.torsoSocket.children.length).toBe(0);
    expect(rig.headSocket.children.length).toBe(0);
    expect(rig.legsSocket.children.length).toBe(0);
    expect(rig.capeSocket.children.length).toBe(0);

    // Twilight shader hook active
    expect(rig.tunicMat.customProgramCacheKey()).toContain('tp_');
    expect(rig.hoodLiningMat?.customProgramCacheKey()).toContain('tp_');

    // Distinct Male/Female proportions & hex tinting preserved
    const base = {
      headgear: 'hair' as const,
      hairStyle: 'swept' as const,
      hairColor: '#c89b3c',
      tunicColor: '#1f4e3d',
      capeColor: '#7a1f2b',
      skinColor: '#e8c4a0'
    };
    applyPlayerAppearance(rig, { ...base, gender: 'male' });
    const maleShoulderX = rig.rightArmPivot.position.x;
    const maleTunicX = rig.tunicMesh.scale.x;
    expect(rig.tunicMat.color.getHexString()).toBe('1f4e3d');
    expect(rig.capeMat.color.getHexString()).toBe('7a1f2b');
    expect(rig.hairMat.color.getHexString()).toBe('c89b3c');
    expect(rig.skinMat.color.getHexString()).toBe('e8c4a0');

    applyPlayerAppearance(rig, { ...base, gender: 'female' });
    expect(rig.rightArmPivot.position.x).toBeLessThan(maleShoulderX);
    expect(rig.tunicMesh.scale.x).toBeLessThan(maleTunicX);

    // Breathing animation must NOT clobber female tunicMesh.scale.x and syncs accessories
    const femaleTunicX = rig.tunicMesh.scale.x;
    const y0 = rig.torsoPivot.position.y;
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 0.65,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'accurate',
      attackPulse: 0,
      gatherPulse: 0
    });
    expect(rig.tunicMesh.scale.x).toBeCloseTo(femaleTunicX, 5);
    expect(rig.torsoPivot.position.y).not.toBe(y0);
    expect(rig.root.userData.genderParts.belt.scale.x).toBeLessThan(1.0);
    expect(rig.root.userData.genderParts.tabardFront.scale.x).toBeLessThan(1.0);
    expect(rig.root.userData.genderParts.leftPauldron.scale.x).toBeLessThan(1.0);

    // Walk & attack pulse
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.2,
      isWalking: true,
      walkPhase: 1.4,
      combatStyle: 'accurate',
      attackPulse: 0.55,
      gatherPulse: 0
    });
    assertAllFinite(rig.root);
  });

  it('produces outward-facing cap and side winding on sculpted tube geometries', () => {
    const computeSignedVolume = (mesh: THREE.Mesh): number => {
      const geo = mesh.geometry;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const idx = geo.index;
      if (!idx) return 0;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const cross = new THREE.Vector3();
      let vol = 0;
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i));
        b.fromBufferAttribute(pos, idx.getX(i + 1));
        c.fromBufferAttribute(pos, idx.getX(i + 2));
        cross.crossVectors(b, c);
        vol += a.dot(cross) / 6;
      }
      return vol;
    };

    const cow = createSculptedMonster('meadow_cow', getEnemyDef('meadow_cow')!, textures);
    const cowTorso = cow.root.getObjectByName('cowTorso') as THREE.Mesh;
    expect(computeSignedVolume(cowTorso)).toBeGreaterThan(0.1);

    // Check every cap triangle on cowTorso faces outward (dot(normal, p - center) > 0)
    const verifyCapNormals = (mesh: THREE.Mesh): void => {
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const idx = mesh.geometry.index!;
      mesh.geometry.computeBoundingBox();
      const center = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const ac = new THREE.Vector3();
      const triN = new THREE.Vector3();
      const triC = new THREE.Vector3();
      let outward = 0;
      let total = 0;
      for (let i = 0; i < idx.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i));
        b.fromBufferAttribute(pos, idx.getX(i + 1));
        c.fromBufferAttribute(pos, idx.getX(i + 2));
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        triN.crossVectors(ab, ac);
        triC.addVectors(a, b).add(c).multiplyScalar(1 / 3).sub(center);
        if (triN.lengthSq() > 1e-10) {
          total++;
          if (triN.dot(triC) > 0) outward++;
        }
      }
      expect(outward / total).toBeGreaterThan(0.95);
    };
    verifyCapNormals(cowTorso);

    const rat = createSculptedMonster('field_rat', getEnemyDef('field_rat')!, textures);
    verifyCapNormals(rat.root.getObjectByName('ratTorso') as THREE.Mesh);
  });

  it('builds sculpted NPCs for named roles and ambient Dawnport townsfolk', () => {
    const specs = [
      { id: 'aldric', name: 'Captain Aldric', robe: '#1d4ed8', trim: '#eab308' },
      { id: 'torin', name: 'Torin', robe: '#475569', trim: '#e0b96e' },
      { id: 'elara', name: 'Elara', robe: '#9f4f2f', trim: '#e7c9a9' },
      { id: 'veylan', name: 'Veylan', robe: '#155e75', trim: '#67e8f9' },
      { id: 'mirabel', name: 'Lorekeeper Mirabel', robe: '#5b21b6', trim: '#ddd6fe' },
      { id: 'selene', name: 'Harbormaster Selene', robe: '#0f4c5c', trim: '#fbbf24' },
      { id: 'garrick', name: 'Garrick', robe: '#7c2d12', trim: '#fbbf24' },
      { id: 'dawnport_dockhand_1', name: 'Dockhand', robe: '#334155', trim: '#d6d3d1' }
    ];

    for (const spec of specs) {
      const rig = createSculptedNpc(spec, textures);
      expect(rig.root.userData.charArchetype).toBe('npc');
      assertValidContactShadow(rig.root);
      const parts = collectParts(rig.root);
      for (const req of ['npcRobe', 'npcTorso', 'waistBelt', 'pauldron', 'npcBoot']) {
        expect(parts.has(req), `NPC ${spec.id} missing ${req}`).toBe(true);
      }

      animateSculptedNpc(rig, 0.2);
      const h0 = rig.headPivot.rotation.z;
      animateSculptedNpc(rig, 2.4);
      expect(rig.headPivot.rotation.z).not.toBe(h0);
      assertAllFinite(rig.root);
    }
  });

  it('builds anatomically distinct cow, chicken, goblin, raider, rat, skeleton, and ent rigs with animations', () => {
    const cases: Array<{
      enemyId: string;
      archetype: string;
      parts: string[];
      legs: number;
      hasTail?: boolean;
      hasWeapon?: boolean;
    }> = [
      {
        enemyId: 'meadow_cow',
        archetype: 'cow',
        parts: ['cowTorso', 'cowUdder', 'cowHead', 'cowMuzzle', 'cowHorn', 'cowLeg', 'cowTail'],
        legs: 4,
        hasTail: true
      },
      {
        enemyId: 'chicken',
        archetype: 'chicken',
        parts: ['chickenBody', 'chickenWing', 'chickenTailFan', 'chickenComb', 'chickenBeak'],
        legs: 2,
        hasTail: true
      },
      {
        enemyId: 'goblin',
        archetype: 'goblin',
        parts: ['goblinTorso', 'tatteredLoincloth', 'waistBelt', 'goblinSnout', 'goblinEar', 'goblinWeapon'],
        legs: 2,
        hasWeapon: true
      },
      {
        enemyId: 'goblin_raider',
        archetype: 'goblin',
        parts: ['goblinTorso', 'tatteredLoincloth', 'pauldron', 'goblinSnout', 'goblinEar', 'goblinWeapon'],
        legs: 2,
        hasWeapon: true
      },
      {
        enemyId: 'field_rat',
        archetype: 'rat',
        parts: ['ratTorso', 'ratSnout', 'ratHorn', 'ratTail'],
        legs: 4,
        hasTail: true
      },
      {
        enemyId: 'skeleton_archer',
        archetype: 'skeleton',
        parts: ['skeletonPelvis', 'skeletonSpine', 'skeletonRibcage', 'skeletonSkull', 'skeletonBow'],
        legs: 2,
        hasWeapon: true
      }
    ];

    for (const c of cases) {
      const def = getEnemyDef(c.enemyId)!;
      expect(def).toBeDefined();
      const rig = createSculptedMonster(c.enemyId, def, textures);
      expect(rig.root.userData.charArchetype).toBe(c.archetype);
      expect(rig.legs.length).toBe(c.legs);
      if (c.hasTail) expect(rig.tailPivot).toBeDefined();
      if (c.hasWeapon) expect(rig.weaponPivot).toBeDefined();
      assertValidContactShadow(rig.root);

      const parts = collectParts(rig.root);
      for (const p of c.parts) {
        expect(parts.has(p), `${c.enemyId} missing part: ${p}`).toBe(true);
      }

      // Idle breathing delta
      animateSculptedMonster(rig, { time: 0.1, isMoving: false, movePhase: 0, attackPulse: 0, isDead: false });
      const idleScaleY = rig.bodyPivot.scale.y;
      animateSculptedMonster(rig, { time: 1.5, isMoving: false, movePhase: 0, attackPulse: 0, isDead: false });
      expect(rig.bodyPivot.scale.y).not.toBe(idleScaleY);

      // Walk cycle + wind-up + swing + dead pose
      animateSculptedMonster(rig, { time: 2.0, isMoving: true, movePhase: 1.1, attackPulse: 0, isDead: false });
      animateSculptedMonster(rig, { time: 2.2, isMoving: false, movePhase: 0, attackPulse: 0.2, isDead: false });
      const windupX = rig.bodyPivot.rotation.x;
      animateSculptedMonster(rig, { time: 2.4, isMoving: false, movePhase: 0, attackPulse: 0.65, isDead: false });
      expect(rig.bodyPivot.rotation.x).toBeGreaterThan(windupX);
      assertAllFinite(rig.root);

      animateSculptedMonster(rig, { time: 2.6, isMoving: false, movePhase: 0, attackPulse: 0, isDead: true });
      expect(rig.bodyPivot.rotation.x).toBeCloseTo(-Math.PI * 0.42, 3);
    }

    // Standalone Ent + createSculptedMonster('ent')
    const ent = createSculptedEnt(textures);
    expect(ent.root.userData.charArchetype).toBe('ent');
    assertValidContactShadow(ent.root);
    const entParts = collectParts(ent.root);
    for (const p of ['entTrunk', 'entGlowingEye', 'entCanopy', 'entRootLeg', 'entVineArm', 'entVine']) {
      expect(entParts.has(p), `Ent missing part: ${p}`).toBe(true);
    }
    animateSculptedMonster(ent, { time: 1.0, isMoving: true, movePhase: 0.8, attackPulse: 0.5, isDead: false });
    assertAllFinite(ent.root);

    // Non-replaced specialized archetype delegates cleanly
    const wraith = createSculptedMonster('frost_wraith', getEnemyDef('frost_wraith')!, textures);
    expect(wraith.isFloating).toBe(true);
    assertValidContactShadow(wraith.root);
  });

  it('wires sculpted player, NPCs, and monsters cleanly into SceneShell without breaking world contracts', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);

    try {
      const state = createInitialGameState('Hero');
      shell.syncState(state);

      expect(shell.getPlayerRig().root.userData.charArchetype).toBe('player');
      expect(shell.contactShadowCount).toBeGreaterThanOrEqual(40);

      const monsters = shell.getMonsters();
      expect(monsters.length).toBeGreaterThan(10);
      const archetypes = new Set(monsters.map((m) => m.rig.root.userData.charArchetype));
      expect(archetypes.has('cow')).toBe(true);
      expect(archetypes.has('chicken')).toBe(true);
      expect(archetypes.has('goblin')).toBe(true);
      expect(archetypes.has('rat')).toBe(true);
      expect(archetypes.has('skeleton')).toBe(true);

      // Verify SceneShell render loop ticks all sculpted animations cleanly
      expect(() => shell.render(16.6)).not.toThrow();
    } finally {
      shell.dispose();
      container.remove();
    }
  });

  it('builds all 9 sculpted multi-strand hairstyles with zero NaN vertices, exclusive toggles, and matte painterly roughness', () => {
    const allStyles: HairStyle[] = [
      'swept',
      'shaggy',
      'side_part',
      'short',
      'long',
      'ponytail',
      'twin_braids',
      'top_knot',
      'wavy_curls'
    ];
    const rig = createSculptedPlayer(textures);

    // Matte painterly roughness on skin, hair, tunic, cape, and armor trim
    expect(rig.skinMat.roughness).toBeGreaterThanOrEqual(0.78);
    expect(rig.hairMat.roughness).toBeGreaterThanOrEqual(0.78);
    expect(rig.tunicMat.roughness).toBeGreaterThanOrEqual(0.78);
    expect(rig.capeMat.roughness).toBeGreaterThanOrEqual(0.78);

    // Check every mesh in every hairstyle has >= 10 meshes, 0 NaN vertices, and exclusive toggle
    expect(Object.keys(rig.hairStyles).sort()).toEqual([...allStyles].sort());
    for (const style of allStyles) {
      const group = rig.hairStyles[style];
      expect(group).toBeInstanceOf(THREE.Group);
      let meshCount = 0;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount++;
          const pos = obj.geometry.attributes.position as THREE.BufferAttribute;
          expect(pos.count).toBeGreaterThan(0);
          for (let i = 0; i < pos.count; i++) {
            expect(Number.isFinite(pos.getX(i))).toBe(true);
            expect(Number.isFinite(pos.getY(i))).toBe(true);
            expect(Number.isFinite(pos.getZ(i))).toBe(true);
          }
          if (obj.material instanceof THREE.MeshStandardMaterial && obj.material.emissiveIntensity === 0) {
            expect(obj.material.roughness).toBeGreaterThanOrEqual(0.78);
          }
        }
      });
      expect(meshCount, `Style ${style} should have >= 10 sculpted meshes`).toBeGreaterThanOrEqual(10);

      applyPlayerAppearance(rig, {
        headgear: 'hair',
        hairStyle: style,
        hairColor: '#6b4423',
        tunicColor: '#2d5a36',
        capeColor: '#7c1d26',
        skinColor: '#e2c2a3',
        gender: 'male'
      });
      expect(rig.hairGroup.visible).toBe(true);
      expect(rig.hairStyles[style].visible).toBe(true);
      expect(rig.templeLocksGroup.visible).toBe(false);
      for (const other of allStyles) {
        if (other !== style) expect(rig.hairStyles[other].visible).toBe(false);
      }
    }

    // Cosmetic Knight Helm sibling shows for headgear='helm' while keeping headSocket empty
    const cosmeticHelm = rig.helmGroup.getObjectByName('knightHelmCosmetic');
    expect(cosmeticHelm).toBeInstanceOf(THREE.Group);
    applyPlayerAppearance(rig, {
      headgear: 'helm',
      hairStyle: 'swept',
      hairColor: '#6b4423',
      tunicColor: '#2d5a36',
      capeColor: '#7c1d26',
      skinColor: '#e2c2a3',
      gender: 'male'
    });
    expect(rig.helmGroup.visible).toBe(true);
    expect(rig.headSocket.children.length).toBe(0);
    expect(cosmeticHelm!.visible).toBe(true);
    expect(rig.templeLocksGroup.visible).toBe(false);

    // Ranger Hood shows templeLocksGroup and hides cosmetic helm
    applyPlayerAppearance(rig, {
      headgear: 'hood',
      hairStyle: 'swept',
      hairColor: '#6b4423',
      tunicColor: '#2d5a36',
      capeColor: '#7c1d26',
      skinColor: '#e2c2a3',
      gender: 'male'
    });
    expect(rig.hoodGroup.visible).toBe(true);
    expect(rig.templeLocksGroup.visible).toBe(true);
    expect(cosmeticHelm!.visible).toBe(false);
  });

  it('renders all 10 Character Creation hair and headgear options in HudController and softens SceneShell lighting', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    const storage = createMemoryStorage();
    const hud = new HudController({ root, engine, storage });

    const expectedLabels = [
      'Swept Hero',
      'Shaggy Wolf',
      'Side Part',
      'Long Flowing',
      'High Ponytail',
      'Twin Braids',
      'Top Knot',
      'Wavy Curls',
      'Ranger Hood',
      'Knight Helm'
    ];
    const buttons = Array.from(
      root.querySelectorAll('button[data-action="set-hair-style"], button[data-action="set-headgear"]')
    );
    expect(buttons.length).toBe(10);
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(expectedLabels);
    hud.dispose();
    root.remove();

    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);
    try {
      let sun: THREE.DirectionalLight | null = null;
      let hemi: THREE.HemisphereLight | null = null;
      shell.scene.traverse((obj) => {
        if (obj instanceof THREE.DirectionalLight && obj.castShadow) sun = obj;
        if (obj instanceof THREE.HemisphereLight) hemi = obj;
      });
      expect(sun).not.toBeNull();
      expect(hemi).not.toBeNull();
      expect(sun!.intensity).toBeLessThanOrEqual(1.6);
      expect(hemi!.intensity).toBeGreaterThanOrEqual(2.2);
      expect(hemi!.groundColor.getHexString()).toBe('2a2045');
      expect(sun!.color.getHexString()).toBe('ffbe6b');
    } finally {
      shell.dispose();
      container.remove();
    }
  });
});
