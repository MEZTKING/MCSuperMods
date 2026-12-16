/**
 * `pack.mcmeta` on every built-in target (ADR 0158, B1394): the vanilla pack exporters' own file
 * and the one the project's pack settings lower to both carry `min_format`, `max_format` and
 * `pack_format`, so a game of either side of the format change reads them. `pack_format` is
 * never written alone. On 1.21.11 the formats are 94.1 (data) and 75.0 (resources).
 */
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { resourcePackKinds } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { defaultDataPackMcmeta, defaultResourcePackMcmeta } from '../src/index';

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The `pack` section of a `pack.mcmeta`, or a test failure. */
function packOf(data: Json | Uint8Array | undefined): JsonObject {
  const json =
    data instanceof Uint8Array ? (JSON.parse(new TextDecoder().decode(data)) as Json) : data;
  if (!isObject(json) || !isObject(json.pack)) throw new Error('pack.mcmeta has no pack section');
  return json.pack;
}

const FORMAT_KEYS = ['max_format', 'min_format', 'pack_format'];

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'pack.mcmeta on %s',
  (_id, { target }) => {
    const expected = (pack: 'data' | 'resource') => {
      const { major, minor } = target.packFormats[pack];
      return { max_format: [major, minor], min_format: [major, minor], pack_format: major };
    };

    it('writes all three format fields in the vanilla packs it makes up', () => {
      for (const [pack, mcmeta] of [
        ['data', defaultDataPackMcmeta('Ruby', target)],
        ['resource', defaultResourcePackMcmeta('Ruby', target)],
      ] as const) {
        const section = packOf(mcmeta);
        expect(
          Object.keys(section)
            .filter((key) => key.endsWith('format'))
            .sort(),
        ).toEqual(FORMAT_KEYS);
        expect(section).toMatchObject(expected(pack));
      }
    });

    it('never writes pack_format alone from the pack settings, after the target converts them', () => {
      const kind = resourcePackKinds.find((entry) => entry.id === 'minecraft:pack_mcmeta');
      if (kind?.lower === undefined) throw new Error('no pack settings kind');
      const element: Element = {
        formatVersion: 1,
        meta: { createdAt: '2026-01-01T00:00:00.000Z' },
        id: 'ruby:pack',
        kind: kind.id,
        data: { pack: { description: 'Ruby', pack_format: 1, supported_formats: [1, 2] } },
      };
      const lowered = kind.lower(element, target) as OutputFile[];
      const files = target.convertLowered?.(lowered).files ?? lowered;
      expect(files.map((file) => [file.layer, file.path])).toEqual([
        ['resourcepack', 'pack.mcmeta'],
        ['datapack', 'pack.mcmeta'],
      ]);
      for (const file of files) {
        const section = packOf(file.contents as Json | Uint8Array);
        expect(section.supported_formats).toBeUndefined();
        expect(section).toMatchObject(expected(file.layer === 'datapack' ? 'data' : 'resource'));
      }
    });

    if (target.support === 'older') {
      it('has the formats of its own game', () => {
        expect(target.packFormats).toEqual({
          data: { major: 94, minor: 1 },
          resource: { major: 75, minor: 0 },
        });
      });
    }
  },
);
