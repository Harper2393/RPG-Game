// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createEmptyEquipment } from '../src/engine/equipment';
import { EquipmentState } from '../src/engine/types';
import {
  animatePlayer,
  applyPlayerAppearance,
  createArticulatedPlayer,
  getWeaponAnimKind,
  syncPlayerEquipmentMeshes
} from '../src/renderer/ActorModels';
import { createProceduralTextures, ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';

function withItems(overrides: Partial<Record<keyof EquipmentState, string | null>>): EquipmentState {
  const eq = createEmptyEquipment();
  for (const [slot, itemId] of Object.entries(overrides) as Array<[keyof EquipmentState, string | null]>) {
    eq[slot] = itemId ? { itemId, quantity: 1 } : null;
  }
  return eq;
}

function findPrimaryBladeColor(group: THREE.Group): string | null {
  let found: string | null = null;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.ExtrudeGeometry) {
      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial && mat.color.getHexString() !== 'e8bc52') {
        found = mat.color.getHexString();
      }
    }
  });
  return found;
}

describe('Player Equipment 3D Mesh Sync', () => {
  let textures: ProceduralTextureLibrary;

  beforeAll(() => {
    textures = createProceduralTextures();
  });

  afterAll(() => {
    textures.dispose();
  });

  it('creates bare player rig with 6 named sockets and no baked default gear', () => {
    const rig = createArticulatedPlayer(textures);

    expect(rig.rightHandSocket.name).toBe('rightHandSocket');
    expect(rig.leftHandSocket.name).toBe('leftHandSocket');
    expect(rig.headSocket.name).toBe('headSocket');
    expect(rig.torsoSocket.name).toBe('torsoSocket');
    expect(rig.legsSocket.name).toBe('legsSocket');
    expect(rig.capeSocket.name).toBe('capeSocket');

    // Empty slots show no weapon, shield, helm, platebody, platelegs, or cape
    syncPlayerEquipmentMeshes(rig, createEmptyEquipment());
    expect(rig.swordGroup.children.length).toBe(0);
    expect(rig.swordGroup.visible).toBe(false);
    expect(rig.bowGroup.children.length).toBe(0);
    expect(rig.bowGroup.visible).toBe(false);
    expect(rig.staffGroup.children.length).toBe(0);
    expect(rig.staffGroup.visible).toBe(false);
    expect(rig.shieldGroup.children.length).toBe(0);
    expect(rig.shieldGroup.visible).toBe(false);
    expect(rig.headSocket.children.length).toBe(0);
    expect(rig.helmGroup.visible).toBe(false);
    expect(rig.torsoSocket.children.length).toBe(0);
    expect(rig.legsSocket.children.length).toBe(0);
    expect(rig.leftLegArmorGroup.children.length).toBe(0);
    expect(rig.rightLegArmorGroup.children.length).toBe(0);
    expect(rig.capeSocket.children.length).toBe(0);
    expect(rig.capeMesh).toBeNull();
    expect(rig.hairGroup.visible).toBe(true);
    expect(rig.equippedWeaponKind).toBe('unarmed');
  });

  it('swaps weapon geometry across sword -> bow -> staff -> unarmed and does not toggle by combatStyle', () => {
    const rig = createArticulatedPlayer(textures);

    // Sword
    syncPlayerEquipmentMeshes(rig, withItems({ weapon: 'iron_sword', shield: 'iron_shield' }));
    expect(rig.swordGroup.visible).toBe(true);
    expect(rig.swordGroup.children.length).toBeGreaterThan(0);
    expect(rig.bowGroup.visible).toBe(false);
    expect(rig.staffGroup.visible).toBe(false);
    expect(rig.shieldGroup.visible).toBe(true);
    expect(rig.equippedWeaponKind).toBe('melee');

    // Passing ranged combatStyle to animatePlayer must NOT swap sword for bow
    animatePlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.5,
      gatherPulse: 0
    });
    expect(rig.swordGroup.visible).toBe(true);
    expect(rig.bowGroup.visible).toBe(false);

    // Oak shortbow (2H) clears sword and hides shield
    syncPlayerEquipmentMeshes(rig, withItems({ weapon: 'oak_shortbow', shield: 'iron_shield' }));
    expect(rig.bowGroup.visible).toBe(true);
    expect(rig.bowGroup.children.length).toBeGreaterThan(0);
    expect(rig.nockedArrow).not.toBeNull();
    expect(rig.swordGroup.visible).toBe(false);
    expect(rig.swordGroup.children.length).toBe(0);
    expect(rig.shieldGroup.visible).toBe(false);
    expect(rig.shieldGroup.children.length).toBe(0);
    expect(rig.equippedWeaponKind).toBe('bow');

    // Staff
    syncPlayerEquipmentMeshes(rig, withItems({ weapon: 'battlestaff' }));
    expect(rig.staffGroup.visible).toBe(true);
    expect(rig.staffOrb).not.toBeNull();
    expect(rig.bowGroup.visible).toBe(false);
    expect(rig.bowGroup.children.length).toBe(0);
    expect(rig.equippedWeaponKind).toBe('staff');

    // Unarmed clears staff
    syncPlayerEquipmentMeshes(rig, createEmptyEquipment());
    expect(rig.staffGroup.visible).toBe(false);
    expect(rig.staffGroup.children.length).toBe(0);
    expect(rig.equippedWeaponKind).toBe('unarmed');
    expect(getWeaponAnimKind(createEmptyEquipment())).toBe('unarmed');

    // Unarmed attack pose runs cleanly without throwing
    expect(() =>
      animatePlayer(rig, {
        dt: 0.016,
        time: 2.0,
        isWalking: false,
        walkPhase: 0,
        combatStyle: 'accurate',
        attackPulse: 0.5,
        gatherPulse: 0
      })
    ).not.toThrow();
  });

  it('hides hair and hood when head armor is equipped and restores appearance preference when unequipped', () => {
    const rig = createArticulatedPlayer(textures);
    applyPlayerAppearance(rig, {
      headgear: 'hair',
      hairStyle: 'long',
      hairColor: '#6b4423',
      tunicColor: '#2d5a36',
      capeColor: '#7c1d26',
      skinColor: '#e2c2a3',
      gender: 'male'
    });

    syncPlayerEquipmentMeshes(rig, withItems({ head: 'steel_helm' }));
    expect(rig.helmGroup.visible).toBe(true);
    expect(rig.headSocket.children.length).toBe(1);
    expect(rig.hairGroup.visible).toBe(false);
    expect(rig.hoodGroup.visible).toBe(false);

    // Unequipping restores hair
    syncPlayerEquipmentMeshes(rig, createEmptyEquipment());
    expect(rig.helmGroup.visible).toBe(false);
    expect(rig.headSocket.children.length).toBe(0);
    expect(rig.hairGroup.visible).toBe(true);
  });

  it('uses distinct tier colors across bronze, iron, steel, mithril, adamant, and rune swords', () => {
    const rig = createArticulatedPlayer(textures);
    const expected: Array<[string, string]> = [
      ['bronze_sword', 'b07645'],
      ['iron_sword', '82888f'],
      ['steel_sword', 'c4ccd4'],
      ['mithril_sword', '3f63b5'],
      ['adamant_sword', '3d7550'],
      ['rune_sword', '38bfd4']
    ];
    const seen = new Set<string>();
    for (const [id, hex] of expected) {
      syncPlayerEquipmentMeshes(rig, withItems({ weapon: id }));
      const color = findPrimaryBladeColor(rig.swordGroup);
      expect(color).toBe(hex);
      seen.add(color!);
    }
    expect(seen.size).toBe(expected.length);
  });

  it('toggles body, legs, and cape meshes and animates cape only when equipped', () => {
    const rig = createArticulatedPlayer(textures);
    syncPlayerEquipmentMeshes(
      rig,
      withItems({ body: 'mithril_body', legs: 'mithril_legs', cape: 'travelers_cape' })
    );
    expect(rig.torsoSocket.children.length).toBe(1);
    expect(rig.legsSocket.children.length).toBe(1);
    expect(rig.leftLegArmorGroup.children.length).toBe(1);
    expect(rig.rightLegArmorGroup.children.length).toBe(1);
    expect(rig.capeSocket.children.length).toBe(1);
    expect(rig.capeMesh).not.toBeNull();

    expect(() =>
      animatePlayer(rig, {
        dt: 0.016,
        time: 1.5,
        isWalking: true,
        walkPhase: 1.2,
        combatStyle: 'accurate',
        attackPulse: 0,
        gatherPulse: 0
      })
    ).not.toThrow();

    // Unchanging signature should keep exact same child instance
    const bodyChild = rig.torsoSocket.children[0];
    syncPlayerEquipmentMeshes(
      rig,
      withItems({ body: 'mithril_body', legs: 'mithril_legs', cape: 'warden_cape' })
    );
    expect(rig.torsoSocket.children[0]).toBe(bodyChild);
  });
});
