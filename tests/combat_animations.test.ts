// @vitest-environment jsdom
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { createProceduralTextures, type ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import { createEmptyEquipment } from '../src/engine/equipment';
import { type EquipmentState } from '../src/engine/types';
import {
  animateSculptedPlayer,
  classifyEquippedWeapon,
  createSculptedPlayer,
  syncSculptedPlayerEquipment,
  updateBowStringDraw,
  type EquippedWeaponMeta
} from '../src/world/fantasyCharacters';
import {
  SPELL_ELEMENT_ORDER,
  SPELL_ELEMENT_PALETTES,
  buildArrowProjectileMesh,
  buildSpellProjectileMesh,
  createCastRuneRingMesh,
  createOrientedMeleeSlashArc,
  createSpellImpactBurst,
  isMagicCastActive,
  resolveSpellElement,
  tintCastRuneRingMesh
} from '../src/renderer/SceneShell';

function equip(weapon?: string, shield?: string): EquipmentState {
  const eq = createEmptyEquipment();
  if (weapon) eq.weapon = { itemId: weapon, quantity: 1 };
  if (shield) eq.shield = { itemId: shield, quantity: 1 };
  return eq;
}

function assertFiniteTree(root: THREE.Object3D): void {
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

describe('Combat grips, weapon orientations, animations & VFX', () => {
  let textures: ProceduralTextureLibrary;

  beforeAll(() => {
    textures = createProceduralTextures();
  });

  afterAll(() => {
    textures.dispose();
  });

  it('mounts bowGroup in off-hand leftHandSocket and aligns sockets directly to sculpted hand palms', () => {
    const rig = createSculptedPlayer(textures);

    expect(rig.bowGroup.parent).toBe(rig.leftHandSocket);
    expect(rig.shieldGroup.parent).toBe(rig.leftHandSocket);
    expect(rig.swordGroup.parent).toBe(rig.rightHandSocket);
    expect(rig.staffGroup.parent).toBe(rig.rightHandSocket);

    expect(rig.weaponMount.position.distanceTo(rig.rightHand.position)).toBeLessThan(0.01);
    expect(rig.leftHandSocket.position.distanceTo(rig.leftHand.position)).toBeLessThan(0.01);
  });

  it('classifies and syncs weapon grip metadata across all weapon categories without NaN or empty meshes', () => {
    expect(classifyEquippedWeapon(null)).toBe('unarmed');
    expect(classifyEquippedWeapon('iron_sword', 'melee')).toBe('sword');
    expect(classifyEquippedWeapon('steel_dagger', 'melee')).toBe('dagger');
    expect(classifyEquippedWeapon('mithril_scimitar', 'melee')).toBe('scimitar');
    expect(classifyEquippedWeapon('iron_axe', 'melee')).toBe('axe');
    expect(classifyEquippedWeapon('steel_pickaxe', 'melee')).toBe('axe');
    expect(classifyEquippedWeapon('bronze_mace', 'melee')).toBe('mace');
    expect(classifyEquippedWeapon('iron_warhammer', 'melee')).toBe('warhammer');
    expect(classifyEquippedWeapon('adamant_greatsword', 'melee', true)).toBe('two_hand');
    expect(classifyEquippedWeapon('magic_longbow', 'ranged', true)).toBe('bow');
    expect(classifyEquippedWeapon('eldorian_staff', 'magic')).toBe('staff');
    expect(classifyEquippedWeapon('arcane_wand', 'magic')).toBe('wand');

    const rig = createSculptedPlayer(textures);
    const cases: Array<{ item: string; expectedCat: string; shield?: string }> = [
      { item: 'iron_sword', expectedCat: 'sword', shield: 'iron_shield' },
      { item: 'steel_dagger', expectedCat: 'dagger', shield: 'wooden_shield' },
      { item: 'mithril_scimitar', expectedCat: 'scimitar', shield: 'rune_shield' },
      { item: 'iron_axe', expectedCat: 'axe', shield: 'bronze_shield' },
      { item: 'steel_pickaxe', expectedCat: 'axe' },
      { item: 'adamant_greatsword', expectedCat: 'two_hand' },
      { item: 'oak_shortbow', expectedCat: 'bow' },
      { item: 'magic_longbow', expectedCat: 'bow' },
      { item: 'apprentice_staff', expectedCat: 'staff' },
      { item: 'eldorian_staff', expectedCat: 'staff' },
      { item: 'runic_sceptre', expectedCat: 'staff' }
    ];

    for (const c of cases) {
      syncSculptedPlayerEquipment(rig, equip(c.item, c.shield));
      rig.root.updateMatrixWorld(true);
      const meta = rig.root.userData.equippedWeaponMeta as EquippedWeaponMeta;
      expect(meta.itemId).toBe(c.item);
      expect(meta.category).toBe(c.expectedCat);
      expect(meta.tier.length).toBeGreaterThan(0);
      assertFiniteTree(rig.root);

      const box = new THREE.Box3().setFromObject(
        c.expectedCat === 'bow'
          ? rig.bowGroup
          : c.expectedCat === 'staff'
            ? rig.staffGroup
            : rig.swordGroup
      );
      expect(box.isEmpty()).toBe(false);
    }

    // Verify shield sits on left outer side with heraldic +Z face pointing forward
    syncSculptedPlayerEquipment(rig, equip('iron_sword', 'rune_shield'));
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'accurate',
      attackPulse: 0,
      gatherPulse: 0
    });
    rig.root.updateMatrixWorld(true);
    const shieldChild = rig.shieldGroup.children[0];
    const shieldWorldPos = new THREE.Vector3();
    shieldChild.getWorldPosition(shieldWorldPos);
    const shieldQuat = new THREE.Quaternion();
    shieldChild.getWorldQuaternion(shieldQuat);
    const shieldFront = new THREE.Vector3(0, 0, 1).applyQuaternion(shieldQuat);
    expect(shieldWorldPos.x).toBeLessThan(-0.2);
    expect(shieldFront.z).toBeGreaterThan(0.75);

    // Verify axe cutting blade faces forward (+Z chop plane) rather than sideways (±X)
    syncSculptedPlayerEquipment(rig, equip('iron_axe', 'bronze_shield'));
    rig.root.updateMatrixWorld(true);
    const axeChild = rig.swordGroup.children[0];
    const axeQuat = new THREE.Quaternion();
    axeChild.getWorldQuaternion(axeQuat);
    const axeEdgeWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(axeQuat);
    expect(Math.abs(axeEdgeWorld.z)).toBeGreaterThan(0.45);
    expect(Math.abs(axeEdgeWorld.x)).toBeLessThan(0.25);
  });

  it('animates true off-hand bow-draw stance with sideways torso, counter-rotated head, vertical bow, bending string, and arrow release/re-nock', () => {
    const rig = createSculptedPlayer(textures);
    syncSculptedPlayerEquipment(rig, equip('magic_longbow'));

    // Idle
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 0.5,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0,
      gatherPulse: 0
    });
    const bowString = rig.bowGroup.userData.bowString as {
      upper: THREE.Mesh;
      lower: THREE.Mesh;
      drawPull: number;
    };
    expect(bowString).toBeDefined();
    expect(bowString.drawPull).toBe(0);
    expect(rig.nockedArrow?.visible).toBe(true);

    // Manual draw helper bends string & pulls arrow back
    updateBowStringDraw(rig, 0.25);
    expect(bowString.drawPull).toBeCloseTo(0.25, 4);
    expect(rig.nockedArrow?.position.z).toBeCloseTo(-0.25, 4);
    expect(bowString.upper.rotation.x).toBeGreaterThan(0.2);
    expect(bowString.lower.rotation.x).toBeLessThan(-0.2);

    // Mid-draw phase (p = 1 - 0.70 = 0.30): smoothly drawing back, arrow seated on rest shelf
    expect(rig.nockedArrow?.position.y).toBeCloseTo(0.055, 3);
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 0.8,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.7,
      gatherPulse: 0
    });
    rig.root.updateMatrixWorld(true);
    expect(rig.nockedArrow?.visible).toBe(true);
    expect(bowString.drawPull).toBeGreaterThan(0.05);
    expect(bowString.drawPull).toBeLessThan(0.2);

    // Peak hold/aim phase (p = 1 - 0.35 = 0.65): full draw held steady at cheek
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.35,
      gatherPulse: 0
    });
    rig.root.updateMatrixWorld(true);
    expect(rig.torsoPivot.rotation.y).toBeGreaterThan(0.6);
    expect(rig.headPivot.rotation.y).toBeLessThan(-0.6);
    expect(rig.leftArmPivot.rotation.x).toBeLessThan(-0.9);
    expect(rig.nockedArrow?.visible).toBe(true);
    expect(rig.nockedArrow?.position.z).toBeLessThan(-0.2);
    expect(bowString.drawPull).toBeGreaterThan(0.2);

    // Check bow limbs stay dead vertical & point straight +Z during draw
    const bowQuat = new THREE.Quaternion();
    rig.bowGroup.getWorldQuaternion(bowQuat);
    const bowUp = new THREE.Vector3(0, 1, 0).applyQuaternion(bowQuat);
    const bowFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(bowQuat);
    expect(bowUp.y).toBeGreaterThan(0.95);
    expect(bowFwd.z).toBeGreaterThan(0.95);

    // Check right drawing hand aligns tightly behind the arrow nock on the bowstring
    const builtBow = rig.bowGroup.children[0];
    const nockWorld = new THREE.Vector3(0, 0.055, -0.19 - bowString.drawPull);
    builtBow.localToWorld(nockWorld);
    const rHandWorld = new THREE.Vector3();
    rig.rightHand.getWorldPosition(rHandWorld);
    expect(rHandWorld.distanceTo(nockWorld)).toBeLessThan(0.08);

    // Release phase (p = 1 - 0.24 = 0.76): arrow snapped loose & hidden
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.2,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.24,
      gatherPulse: 0
    });
    expect(rig.nockedArrow?.visible).toBe(false);
    expect(bowString.drawPull).toBeLessThan(0.12);

    // End of release / recoil (p = 1 - 0.20 = 0.80): string fully rebounded
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.25,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.2,
      gatherPulse: 0
    });
    expect(rig.nockedArrow?.visible).toBe(false);
    expect(bowString.drawPull).toBeCloseTo(0, 4);

    // Late recovery (p = 1 - 0.08 = 0.92): arrow re-nocked
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.4,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.08,
      gatherPulse: 0
    });
    expect(rig.nockedArrow?.visible).toBe(true);
  });

  it('animates magic skyward windup with swirling rune charge and dramatic forward lunge release', () => {
    const rig = createSculptedPlayer(textures);
    syncSculptedPlayerEquipment(rig, equip('eldorian_staff'));

    const castCharge = rig.staffGroup.userData.castCharge as {
      group: THREE.Group;
      outerRingMat: THREE.MeshBasicMaterial;
      outerRing: THREE.Mesh;
    };
    expect(castCharge).toBeDefined();

    // Idle: staff upright above shoulder, cast charge hidden
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 0.4,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'magic_autocast',
      attackPulse: 0,
      gatherPulse: 0
    });
    rig.root.updateMatrixWorld(true);
    expect(castCharge.group.visible).toBe(false);
    const orbPos = new THREE.Vector3();
    rig.staffOrb!.getWorldPosition(orbPos);
    const shoulderPos = new THREE.Vector3();
    rig.rightArmPivot.getWorldPosition(shoulderPos);
    expect(orbPos.y).toBeGreaterThan(shoulderPos.y + 0.55);
    const staffQuat = new THREE.Quaternion();
    rig.staffGroup.getWorldQuaternion(staffQuat);
    const staffUp = new THREE.Vector3(0, 1, 0).applyQuaternion(staffQuat);
    expect(staffUp.y).toBeGreaterThan(0.92);
    expect(rig.staffGroup.position.z).toBeGreaterThanOrEqual(0.05);

    // Cast windup (p = 1 - 0.64 = 0.36): skyward raise, back arch, glowing swirling rune ring
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'magic_autocast',
      attackPulse: 0.64,
      gatherPulse: 0,
      castElementColor: '#f97316'
    });
    expect(rig.rightArmPivot.rotation.x).toBeLessThan(-1.5);
    expect(rig.torsoPivot.rotation.x).toBeLessThan(-0.08);
    expect(castCharge.group.visible).toBe(true);
    expect(castCharge.group.scale.x).toBeGreaterThan(0.8);
    const windupRingZ = castCharge.outerRing.rotation.z;
    expect(castCharge.outerRingMat.color.getHexString()).toBe('f97316');

    // Cast release lunge (p = 1 - 0.38 = 0.62): dramatic forward sweep & torso lunge
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.25,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'magic_autocast',
      attackPulse: 0.38,
      gatherPulse: 0,
      castElementColor: '#0ea5e9'
    });
    expect(rig.torsoPivot.rotation.x).toBeGreaterThan(0.05);
    expect(rig.rightArmPivot.rotation.x).toBeGreaterThan(-1.5);
    expect(castCharge.outerRing.rotation.z).not.toBe(windupRingZ);
    expect(castCharge.outerRingMat.color.getHexString()).toBe('0ea5e9');
  });

  it('animates all 3 melee swing variants (overhead, horizontal, thrust) plus shield brace and 2H cross-grip', () => {
    const rig = createSculptedPlayer(textures);
    syncSculptedPlayerEquipment(rig, equip('rune_sword', 'rune_shield'));

    // Variant 0: Overhead Chop (windup p=0.18 -> snap p=0.55)
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'accurate',
      attackPulse: 0.82,
      gatherPulse: 0,
      swingVariant: 0
    });
    const ovWind = rig.rightArmPivot.rotation.x;
    expect(ovWind).toBeLessThan(-1.8);
    expect(rig.leftArmPivot.rotation.x).toBeLessThan(-0.4); // shield braced forward
    expect(rig.shieldGroup.rotation.y).toBeGreaterThan(0.2);

    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.15,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'accurate',
      attackPulse: 0.45,
      gatherPulse: 0,
      swingVariant: 0
    });
    expect(rig.rightArmPivot.rotation.x).toBeGreaterThan(ovWind + 1.4);

    // Variant 1: Horizontal Slash (windup p=0.18 -> snap p=0.55)
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 2.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'aggressive',
      attackPulse: 0.82,
      gatherPulse: 0,
      swingVariant: 1
    });
    expect(rig.torsoPivot.rotation.y).toBeGreaterThan(0.3);
    expect(rig.rightArmPivot.rotation.y).toBeGreaterThan(0.4);

    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 2.15,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'aggressive',
      attackPulse: 0.45,
      gatherPulse: 0,
      swingVariant: 1
    });
    expect(rig.torsoPivot.rotation.y).toBeLessThan(-0.3);
    expect(rig.rightArmPivot.rotation.y).toBeLessThan(-0.4);

    // Variant 2: Thrust / Lunge (snap p=0.55)
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 3.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'controlled',
      attackPulse: 0.45,
      gatherPulse: 0,
      swingVariant: 2
    });
    expect(rig.torsoPivot.rotation.x).toBeGreaterThan(0.2);
    expect(rig.weaponMount.rotation.x).toBeGreaterThan(0.8);
    expect(rig.leftLegPivot.rotation.x).toBeLessThan(-0.25);

    // Two-handed greatsword hides shield & crosses left arm over
    syncSculptedPlayerEquipment(rig, equip('rune_greatsword', 'rune_shield'));
    expect(rig.shieldGroup.visible).toBe(false);
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 4.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'aggressive',
      attackPulse: 0.5,
      gatherPulse: 0,
      swingVariant: 0
    });
    expect(rig.leftArmPivot.rotation.z).toBeGreaterThan(0.3);
    assertFiniteTree(rig.root);
  });

  it('builds arrow fletching trail, all 4 elemental spell VFX + impact bursts, and 3 oriented melee slash arcs with clean disposal', () => {
    // 1) Arrow projectile with 3 fletching fins + wispy trail
    const arrow = buildArrowProjectileMesh();
    expect(arrow.group.userData.vfx).toBe('arrow_projectile');
    const fletch = arrow.group.getObjectByName('arrow_fletching');
    expect(fletch).toBeDefined();
    expect(fletch?.children.length).toBe(3);
    arrow.trail.update(0.016, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
    arrow.trail.update(0.016, new THREE.Vector3(0, 1.2, 2), new THREE.Vector3(0, 0.1, 1));
    arrow.trail.dispose();

    // 2) Spell element resolver maps themed staves & cycles all 4 deterministically
    expect(resolveSpellElement('eldorian_staff', 0)).toBe('fireball');
    expect(resolveSpellElement('apprentice_staff', 0)).toBe('water_bolt');
    expect(resolveSpellElement('earth_staff', 0)).toBe('earth_shard');
    expect(resolveSpellElement('runic_sceptre', 0)).toBe('wind_blast');
    expect([0, 1, 2, 3].map((i) => resolveSpellElement('battlestaff', i))).toEqual([
      'fireball',
      'water_bolt',
      'earth_shard',
      'wind_blast'
    ]);

    // 3) All 4 elemental projectiles + impact bursts lifecycle & disposal
    for (const elem of SPELL_ELEMENT_ORDER) {
      const spell = buildSpellProjectileMesh(elem);
      expect(spell.group.userData.spellElement).toBe(elem);
      expect(spell.group.children.length).toBeGreaterThanOrEqual(3);
      spell.trail.update(0.016, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
      spell.trail.dispose();

      const burst = createSpellImpactBurst(elem, new THREE.Vector3(2, 1, 3));
      expect(burst.group.userData.spellElement).toBe(elem);
      expect(burst.group.children.length).toBe(14); // 2 shock rings + 12 radial particles
      expect(burst.update(0.1)).toBe(true);
      expect(burst.progress()).toBeGreaterThan(0.1);
      expect(burst.update(0.5)).toBe(false);
      expect(burst.progress()).toBe(1);
      burst.dispose();
    }

    // 4) All 3 melee slash arc orientations
    const origin = new THREE.Vector3(0, 0, 0);
    const overhead = createOrientedMeleeSlashArc({
      itemId: 'rune_sword',
      origin,
      facingYaw: 0,
      swingStyle: 'overhead'
    });
    const horizontal = createOrientedMeleeSlashArc({
      itemId: 'mithril_scimitar',
      origin,
      facingYaw: Math.PI * 0.5,
      swingStyle: 'horizontal'
    });
    const thrust = createOrientedMeleeSlashArc({
      itemId: 'steel_dagger',
      origin,
      facingYaw: -Math.PI * 0.25,
      swingStyle: 'thrust'
    });

    expect(overhead.mesh.userData.swingStyle).toBe('overhead');
    expect(horizontal.mesh.userData.swingStyle).toBe('horizontal');
    expect(thrust.mesh.userData.swingStyle).toBe('thrust');
    expect(Math.abs(overhead.mesh.rotation.z - Math.PI * 0.5)).toBeLessThan(0.01);

    expect(overhead.update(0.08)).toBe(true);
    expect(horizontal.update(0.08)).toBe(true);
    expect(thrust.update(0.08)).toBe(true);
    expect(overhead.update(0.35)).toBe(false);
    expect(horizontal.update(0.35)).toBe(false);
    expect(thrust.update(0.35)).toBe(false);

    overhead.dispose();
    horizontal.dispose();
    thrust.dispose();
  });

  it('positions melee hilts so crossguards/heads sit strictly in front of the right hand palm center across all weapon classes', () => {
    const rig = createSculptedPlayer(textures);
    const cases: Array<{ item: string; localGuardY: number; minGripClearanceY: number }> = [
      { item: 'bronze_sword', localGuardY: 0.1, minGripClearanceY: 0.12 },
      { item: 'rune_sword', localGuardY: 0.1, minGripClearanceY: 0.12 },
      { item: 'steel_dagger', localGuardY: 0.095, minGripClearanceY: 0.1 },
      { item: 'mithril_scimitar', localGuardY: 0.1, minGripClearanceY: 0.12 },
      { item: 'iron_axe', localGuardY: 0.64, minGripClearanceY: 0.6 },
      { item: 'steel_pickaxe', localGuardY: 0.66, minGripClearanceY: 0.6 },
      { item: 'adamant_greatsword', localGuardY: 0.11, minGripClearanceY: 0.16 }
    ];

    for (const c of cases) {
      syncSculptedPlayerEquipment(rig, equip(c.item));
      const built = rig.swordGroup.children[0];
      expect(built).toBeDefined();
      // Guard / head Y in swordGroup space (where right hand palm center sits at y = 0)
      const guardYInHand = built.position.y + c.localGuardY;
      expect(guardYInHand).toBeGreaterThanOrEqual(c.minGripClearanceY);
      expect(built.position.z).toBeGreaterThanOrEqual(0.015);
    }
  });

  it('prioritizes magic_autocast and active spell casting even with a sword equipped and maps selectedSpell elements accurately', () => {
    // 1) isMagicCastActive detects autocast regardless of equipped weapon
    expect(isMagicCastActive('magic_autocast', 'melee')).toBe(true);
    expect(isMagicCastActive('magic_autocast', 'bow')).toBe(true);
    expect(isMagicCastActive('magic_autocast', 'unarmed')).toBe(true);
    expect(isMagicCastActive('accurate', 'staff')).toBe(true);
    expect(isMagicCastActive('accurate', 'melee', { spellId: 'wind_strike' })).toBe(true);
    expect(isMagicCastActive('accurate', 'melee', { style: 'magic_autocast' })).toBe(true);
    expect(isMagicCastActive('accurate', 'melee', { attackType: 'magic' })).toBe(true);
    expect(isMagicCastActive('accurate', 'melee')).toBe(false);
    expect(isMagicCastActive('ranged_accurate', 'bow')).toBe(false);

    // 2) resolveSpellElement honors selectedSpell before weapon item affinity
    expect(resolveSpellElement('rune_sword', 0, 'wind_strike')).toBe('wind_blast');
    expect(resolveSpellElement('eldorian_staff', 0, 'water_bolt')).toBe('water_bolt');
    expect(resolveSpellElement('battlestaff', 0, 'earth_wave')).toBe('earth_shard');
    expect(resolveSpellElement('apprentice_staff', 0, 'fire_blast')).toBe('fireball');
    expect(resolveSpellElement('battlestaff', 0, 'eldorian_surge')).toBe('fireball');

    // 3) Casting with a sword equipped plays skyward cast animation with glowing palm orb (not melee swing)
    const rig = createSculptedPlayer(textures);
    syncSculptedPlayerEquipment(rig, equip('rune_sword', 'rune_shield'));
    expect(rig.staffGroup.visible).toBe(false);

    const handCastCharge = rig.root.userData.handCastCharge as {
      group: THREE.Group;
      outerRingMat: THREE.MeshBasicMaterial;
    };
    expect(handCastCharge).toBeDefined();

    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 0.8,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'magic_autocast',
      equippedWeaponKind: 'staff',
      attackPulse: 0.65,
      gatherPulse: 0,
      castElementColor: SPELL_ELEMENT_PALETTES.wind_blast.primary
    });
    expect(rig.rightArmPivot.rotation.x).toBeLessThan(-1.5);
    expect(rig.torsoPivot.rotation.x).toBeLessThan(-0.08);
    expect(handCastCharge.group.visible).toBe(true);
    expect(handCastCharge.outerRingMat.color.getHexString()).toBe('2dd4bf');

    // Back to idle hides palm orb cleanly
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.5,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'magic_autocast',
      equippedWeaponKind: 'melee',
      attackPulse: 0,
      gatherPulse: 0
    });
    expect(handCastCharge.group.visible).toBe(false);
  });

  it('builds and retints the grounded elemental castRuneRing across wind, water, earth, and fire spells', () => {
    const ring = createCastRuneRingMesh('wind_blast');
    expect(ring.name).toBe('castRuneRing');
    expect(ring.userData.vfx).toBe('cast_rune_ring');
    const mats = ring.userData.materials as THREE.MeshBasicMaterial[];
    expect(mats.length).toBe(3);

    for (const elem of SPELL_ELEMENT_ORDER) {
      tintCastRuneRingMesh(ring, elem);
      expect(ring.userData.spellElement).toBe(elem);
      const expectedHex = new THREE.Color(SPELL_ELEMENT_PALETTES[elem].primary).getHexString();
      expect(mats[0].color.getHexString()).toBe(expectedHex);
    }

    // Verify clean traversal disposal
    ring.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m.dispose();
      }
    });
  });
});
