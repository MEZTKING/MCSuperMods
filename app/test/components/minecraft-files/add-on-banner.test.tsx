/**
 * The banner's words and Put back's target for a change to a mod an add-on changes (ADR 0151
 * D11; B1252), beside Minecraft's, which stay as ADR 0150 wrote them.
 */

import { describe, expect, it } from 'vitest';
import {
  bannerWords,
  putBackTargetOf,
} from '../../../src/renderer/src/components/minecraft-files/banner/ChangeBanner';

describe('the banner of an add-on’s change (ADR 0151 D11)', () => {
  it('names the mod, and Minecraft when no mod is given', () => {
    expect(bannerWords({ how: 'replaces' }, 'Lumen')).toEqual({
      title: 'This changes Lumen itself',
      line: 'Every world that uses your add-on gets yours in place of Lumen’s.',
    });
    expect(bannerWords({ how: 'adds-to' }, 'Lumen').title).toBe("This adds to Lumen's list");
    expect(bannerWords({ how: 'replaces' }).title).toBe('This changes Minecraft itself');
  });

  it('puts a mod’s picture back in the mod’s namespace', () => {
    const record = {
      packPath: 'assets/lumen/textures/block/lamp.png',
      how: 'replaces' as const,
      asset: 'textures/block/lamp.png',
      namespace: 'lumen',
    };
    expect(putBackTargetOf(record)).toEqual({
      asset: 'textures/block/lamp.png',
      namespace: 'lumen',
    });
    const { namespace: _gone, ...minecraft } = record;
    expect(putBackTargetOf(minecraft)).toEqual({ asset: 'textures/block/lamp.png' });
  });
});
