import { describe, expect, it } from 'vitest';
import { getOsrsLevelColor } from '../src/engine/levelColors';

describe('OSRS-style enemy level colours', () => {
  it('colors weaker enemies green, equal yellow, and stronger orange/red', () => {
    expect(getOsrsLevelColor(1, 3)).toBe('#c0ff00'); // slightly lower
    expect(getOsrsLevelColor(3, 3)).toBe('#ffff00'); // equal
    expect(getOsrsLevelColor(5, 3)).toBe('#ffc000'); // slightly higher
    expect(getOsrsLevelColor(10, 3)).toBe('#ff4000'); // much higher
    expect(getOsrsLevelColor(20, 3)).toBe('#ff0000');
    expect(getOsrsLevelColor(1, 13)).toBe('#00ff00'); // much lower
  });
});