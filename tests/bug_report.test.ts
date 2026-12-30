// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildBugReport, buildBugReportUrl } from '../src/ui/HudController';

describe('Bug report URL builder', () => {
  it('builds markdown body with diagnostics', () => {
    const ctx = {
      areaName: 'Dawnport',
      player: { x: 1, y: 2, z: 3 },
      combatLevel: 10,
      totalLevel: 50,
      activeQuests: ['q1'],
      viewport: { width: 800, height: 600 },
      userAgent: 'UA',
      chronicle: ['a', 'b'],
      description: 'fell through floor'
    };
    const body = buildBugReport(ctx);
    expect(body).toContain('Dawnport');
    expect(body).toContain('1, 2, 3');
    expect(body).toContain('fell through floor');
  });

  it('builds github url with encoded title and body', () => {
    const url = buildBugReportUrl({ description: 'hi there' });
    expect(url).toBe(
      `https://github.com/Harper2393/RPG-Game/issues/new?title=${encodeURIComponent('Bug Report')}&body=${encodeURIComponent(
        buildBugReport({ description: 'hi there' })
      )}`
    );
    expect(url).not.toContain('template=');
  });
});