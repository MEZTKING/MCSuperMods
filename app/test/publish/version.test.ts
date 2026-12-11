import { describe, expect, it } from 'vitest';
import type { PublishRecord } from '../../src/renderer/src/publish/record';
import {
  isSemverLike,
  lastPublishedNumber,
  nextNumbers,
  suggestedNumber,
  takenNumbers,
  versionNumberProblem,
} from '../../src/renderer/src/publish/version';

const SHA = 'a'.repeat(128);

function recordOf(...versions: [string, string][]): PublishRecord {
  return {
    modrinth: {
      projectId: 'AbCd1234',
      slug: 'ruby-things',
      title: 'Ruby Things',
      things: [],
      versions: versions.map(([number, publishedAt], index) => ({
        id: `Ver0000${index}`,
        number,
        route: 'fabric-mod',
        gameVersions: ['made-up'],
        publishedAt,
        files: [{ name: `ruby-${number}.jar`, sha512: SHA }],
      })),
    },
  };
}

describe('the version number (ADR 0152 D5)', () => {
  it('reads the newest number published', () => {
    const record = recordOf(
      ['1.0.0', '2026-12-01T00:00:00.000Z'],
      ['1.1.0', '2026-12-05T00:00:00Z'],
    );
    expect(lastPublishedNumber(record)).toBe('1.1.0');
    expect(lastPublishedNumber({})).toBeNull();
  });

  it('suggests the next patch, minor and major numbers', () => {
    expect(nextNumbers('1.2.3')).toEqual({ patch: '1.2.4', minor: '1.3.0', major: '2.0.0' });
    expect(nextNumbers('v2')).toEqual({ patch: 'v2.0.1', minor: 'v2.1.0', major: 'v3.0.0' });
    expect(nextNumbers('1.4-beta.2')).toEqual({ patch: '1.4.1', minor: '1.5.0', major: '2.0.0' });
    expect(nextNumbers('beta')).toBeNull();
  });

  it('starts from the next patch, else the mod’s own version, else the default', () => {
    expect(suggestedNumber(recordOf(['1.0.0', '2026-12-01T00:00:00Z']), '9.9.9')).toBe('1.0.1');
    expect(suggestedNumber({}, '0.3.0')).toBe('0.3.0');
    expect(suggestedNumber({}, null)).toBe('1.0.0');
  });

  it('checks semantic versions loosely, as Modrinth would like them', () => {
    expect(isSemverLike('1.2.0')).toBe(true);
    expect(isSemverLike('1.2.0-beta.1+build.5')).toBe(true);
    expect(isSemverLike('1.2')).toBe(false);
    expect(isSemverLike('first')).toBe(false);
  });

  it('counts the numbers the record and the project already have', () => {
    const taken = takenNumbers(recordOf(['1.0.0', '2026-12-01T00:00:00Z']), {
      versions: [{ versionNumber: '0.9.0' }],
    });
    expect([...taken].sort()).toEqual(['0.9.0', '1.0.0']);
  });

  it('blocks an empty, unusable or taken number', () => {
    const taken = new Set(['1.0.0']);
    expect(versionNumberProblem(' ', taken)).toBe('Give this version a number, such as 1.0.0.');
    expect(versionNumberProblem('1.0 beta', taken)).toContain('with no spaces');
    expect(versionNumberProblem('1.0.0', taken)).toBe(
      'Your project on Modrinth already has a version 1.0.0. Choose another number.',
    );
    expect(versionNumberProblem('1.0.1', taken)).toBeNull();
  });
});
