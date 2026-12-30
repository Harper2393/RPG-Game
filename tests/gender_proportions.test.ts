// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import {
  applyPlayerAppearance,
  createArticulatedPlayer
} from '../src/renderer/ActorModels';
import { createProceduralTextures } from '../src/renderer/ProceduralTextures';
import { SceneShell } from '../src/renderer/SceneShell';
import { HudController } from '../src/ui/HudController';

let getContextSpy: { mockRestore: () => void } | null = null;
beforeAll(() => {
  if (typeof HTMLCanvasElement !== 'undefined') {
    getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  }
});
afterAll(() => {
  getContextSpy?.mockRestore();
});

const BASE_APPEARANCE = {
  headgear: 'hair',
  hairStyle: 'short',
  hairColor: '#6b4423',
  tunicColor: '#2d5a36',
  capeColor: '#7c1d26',
  skinColor: '#f2d6be'
} as const;

describe('Character gender: starter-class removal, gender selector, and 3D proportions', () => {
  it('uses distinct female and male body/facial proportions and resets to male', () => {
    const textures = createProceduralTextures();
    const rig = createArticulatedPlayer(textures);
    const male = { ...BASE_APPEARANCE, gender: 'male' as const };
    const female = { ...BASE_APPEARANCE, gender: 'female' as const };

    applyPlayerAppearance(rig, male);
    const maleShoulderX = rig.rightArmPivot.position.x;
    const maleTunicScaleX = rig.tunicMesh.scale.x;
    const maleChinX = rig.chinMesh.scale.x;
    const maleLidY = rig.eyeLids[0].scale.y;

    applyPlayerAppearance(rig, female);
    expect(rig.rightArmPivot.position.x).toBeLessThan(maleShoulderX);
    expect(rig.leftArmPivot.position.x).toBeGreaterThan(-maleShoulderX);
    expect(rig.rightArmPivot.scale.x).toBeLessThan(1);
    expect(rig.tunicMesh.scale.x).toBeLessThan(maleTunicScaleX);
    expect(rig.chinMesh.scale.x).toBeLessThan(maleChinX);
    expect(rig.eyeLids[0].scale.y).toBeGreaterThan(maleLidY);

    applyPlayerAppearance(rig, male);
    expect(rig.rightArmPivot.position.x).toBeCloseTo(maleShoulderX);
    expect(rig.tunicMesh.scale.x).toBeCloseTo(maleTunicScaleX);
    expect(rig.chinMesh.scale.x).toBeCloseTo(maleChinX);
    expect(rig.eyeLids[0].scale.y).toBeCloseTo(maleLidY);

    textures.dispose();
  });

  it('applies gender live through SceneShell.syncState during and after character creation', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);
    const state = createInitialGameState('Test Hero');
    state.appearance = { ...BASE_APPEARANCE, gender: 'female' as const };

    shell.syncState(state);
    const rig = shell.getPlayerRig();
    expect(rig.rightArmPivot.position.x).toBeLessThan(0.34);
    expect(rig.tunicMesh.scale.x).toBeLessThan(1);

    state.appearance.gender = 'male';
    shell.syncState(state);
    expect(rig.rightArmPivot.position.x).toBeGreaterThan(0.34);
    expect(rig.tunicMesh.scale.x).toBe(1);
    expect(rig.chinMesh.scale.x).toBeCloseTo(0.95);
    expect(rig.eyeLids[0].scale.y).toBe(1);

    shell.dispose();
    container.remove();
  });

  it('renders no starter-class picker and keeps Gender directly below Hero Name', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    const modal = root.querySelector('[data-role="char-create-modal"]') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(modal.textContent).not.toContain('STARTER CLASS');
    expect(modal.textContent).not.toContain('Swordsman');
    expect(modal.textContent).not.toContain('Archer');
    expect(modal.textContent).not.toContain('Battlemage');
    expect(root.querySelector('button[data-action="set-class"]')).toBeNull();

    const heroInput = modal.querySelector('[data-role="hero-name-input"]') as HTMLInputElement;
    const genderLabel = heroInput.nextElementSibling as HTMLElement;
    expect(genderLabel.classList.contains('section-cap')).toBe(true);
    expect(genderLabel.textContent).toBe('Gender');
    expect(genderLabel.nextElementSibling).toBe(modal.querySelector('.modal-subtabs'));

    (modal.querySelector('button[data-action="set-gender"][data-id="female"]') as HTMLButtonElement).click();
    expect(engine.state.appearance.gender).toBe('female');
    expect(engine.state.equipment.weapon?.itemId).toBe('bronze_sword');
    expect(engine.state.equipment.shield?.itemId).toBe('wooden_shield');

    hud.dispose();
    root.remove();
  });
});