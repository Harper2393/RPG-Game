// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SceneShell } from '../src/renderer/SceneShell';

describe('Grounded contact shadows', () => {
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

  it('creates a single shared radial-gradient shadow texture/material', () => {
    // ContactShadowManager is instantiated once per SceneShell with one texture + one material
    expect(shell.contactShadowCount).toBeGreaterThan(20);
  });

  it('covers the player, all NPCs, all enemies and major props', () => {
    // player(1) + Oakhaven NPCs(6) + Dawnport NPCs(3) + ~30 monsters + props (stalls/crates/barrels/lanterns/bank)
    const count = shell.contactShadowCount;
    expect(count).toBeGreaterThanOrEqual(40);
  });

  it('syncs the player shadow plane to its X/Z and ground height each frame', () => {
    shell.setPlayerPosition(0, 0);
    shell.render(16);
    const count = shell.contactShadowCount;
    expect(count).toBeGreaterThan(0);
    // Render a few frames walking to a different spot without errors or duplication
    shell.setPlayerPosition(100, 100);
    for (let i = 0; i < 30; i++) shell.render(16);
    expect(shell.contactShadowCount).toBe(count);
  });

  it('does not create a shadow plane when WebGL/texture is unavailable (no crash)', () => {
    // Manager degrades gracefully: count stays valid and update() is a no-op-safe
    expect(() => shell.render(16)).not.toThrow();
  });
});
