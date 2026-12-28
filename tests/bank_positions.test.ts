// @vitest-environment jsdom
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { SceneShell } from '../src/renderer/SceneShell';

// Regression test: bank teller booth / chest are repositioned to prominent,
// collision-free locations and surfaced through getBankMarkers() for the minimap.
// Oakhaven Keep booth moved from (-15.2, -9.8) NW market square to the east
// courtyard edge near the anvil/shop at building center (16, 1); teller counter
// lands at (18.9, 2.05). Dawnport chest moved from (102, 22) to town center (102, 12).
describe('Bank signage positions', () => {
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

  it('exposes both banks via getBankMarkers at the new prominent locations', () => {
    const markers = shell.getBankMarkers();
    const byId = new Map(markers.map((m) => [m.id, m]));

    expect(markers.length).toBe(2);
    expect(byId.has('oakhaven_bank')).toBe(true);
    expect(byId.has('dawnport_bank')).toBe(true);

    const oakhaven = byId.get('oakhaven_bank')!;
    const dawnport = byId.get('dawnport_bank')!;

    // Oakhaven teller counter (east courtyard edge near anvil/shop)
    expect(oakhaven.x).toBeCloseTo(18.9, 1);
    expect(oakhaven.z).toBeCloseTo(2.05, 1);
    expect(oakhaven.name).toBe('Bank Booth');

    // Dawnport bank chest (town center)
    expect(dawnport.x).toBeCloseTo(102.0, 1);
    expect(dawnport.z).toBeCloseTo(12.0, 1);
    expect(dawnport.name).toBe('Bank Chest');
  });

  it('Oakhaven bank is no longer at its old Northwest Market Square location', () => {
    const oakhaven = shell.getBankMarkers().find((m) => m.id === 'oakhaven_bank')!;
    expect(oakhaven.x).not.toBeCloseTo(-15.2, 1);
    expect(oakhaven.z).not.toBeCloseTo(-9.8, 1);
  });

  it('Dawnport bank chest moved closer to town center (z=6) from z=22', () => {
    const dawnport = shell.getBankMarkers().find((m) => m.id === 'dawnport_bank')!;
    expect(Math.abs(dawnport.z - 6.0)).toBeLessThan(Math.abs(22.0 - 6.0));
    expect(dawnport.z).toBeCloseTo(12.0, 1);
  });
});
