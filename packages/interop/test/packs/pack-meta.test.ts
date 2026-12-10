import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  formatInRange,
  packFormatOf,
  packFormatRangeOf,
  parseLenientJson,
  readPackMeta,
} from '../../src/index';
import { jsonText, MADE_UP_FORMATS } from '../helpers/made-up-packs';

const { data: D, older: O } = MADE_UP_FORMATS;

function meta(text: string) {
  const result = readPackMeta(strToU8(text));
  if (!result.ok) throw new Error(result.reason);
  return result.meta;
}

describe('parseLenientJson', () => {
  it('reads plain JSON and notes nothing', () => {
    expect(parseLenientJson('{"a":[1,2]}')).toEqual({
      value: { a: [1, 2] },
      byteOrderMark: false,
      comments: false,
      trailingCommas: false,
    });
  });

  it('looks past a byte order mark, both kinds of comment and trailing commas', () => {
    const text =
      '\uFEFF{\n  // a line comment\n  "a": [1, 2, /* inside */ ],\n  "b": {"c": 3,},\n}';
    expect(parseLenientJson(text)).toEqual({
      value: { a: [1, 2], b: { c: 3 } },
      byteOrderMark: true,
      comments: true,
      trailingCommas: true,
    });
  });

  it('leaves comment marks and commas inside strings alone', () => {
    const text =
      '{"url": "https://example.invalid/a,]", "s": "/* not a comment */", "q": "a\\"//b",}';
    expect(parseLenientJson(text).value).toEqual({
      url: 'https://example.invalid/a,]',
      s: '/* not a comment */',
      q: 'a"//b',
    });
  });

  it('still refuses text that is not JSON', () => {
    expect(() => parseLenientJson('{"a": }')).toThrow(SyntaxError);
    expect(() => parseLenientJson('{"a": 1 /* never closed')).toThrow(SyntaxError);
  });
});

describe('readPackMeta', () => {
  it('reads pack_format and the description, plain and as a text component', () => {
    const plain = meta(jsonText({ pack: { pack_format: D, description: 'MSM made-up' } }));
    expect(plain.packFormat).toEqual({ major: D, minor: 0 });
    expect(plain.range).toEqual({ min: { major: D, minor: 0 }, max: { major: D, minor: 0 } });
    expect(plain.descriptionText).toBe('MSM made-up');
    const rich = meta(
      jsonText({
        pack: { pack_format: D, description: [{ text: 'Soft ' }, { text: 'pack', extra: ['!'] }] },
      }),
    );
    expect(rich.descriptionText).toBe('Soft pack!');
    expect(rich.description).toEqual([{ text: 'Soft ' }, { text: 'pack', extra: ['!'] }]);
  });

  it('reads every form of supported_formats', () => {
    const forms: [unknown, [number, number]][] = [
      [D, [D, D]],
      [
        [O, D],
        [O, D],
      ],
      [{ min_inclusive: O, max_inclusive: D }, [O, D]],
      [
        [
          [O, 1],
          [D, 2],
        ],
        [O, D],
      ],
    ];
    for (const [form, [min, max]] of forms) {
      const read = meta(jsonText({ pack: { pack_format: O, supported_formats: form } }));
      expect(read.supportedFormats?.min.major).toBe(min);
      expect(read.supportedFormats?.max.major).toBe(max);
      expect(read.range).toEqual(read.supportedFormats);
      expect(read.problems).toEqual([]);
    }
  });

  it('reads min_format and max_format as numbers or major and minor lists, ahead of the rest', () => {
    const read = meta(
      jsonText({
        pack: { pack_format: O, supported_formats: [O, O], min_format: [O, 1], max_format: [D, 3] },
      }),
    );
    expect(read.minFormat).toEqual({ major: O, minor: 1 });
    expect(read.maxFormat).toEqual({ major: D, minor: 3 });
    expect(read.range).toEqual({ min: { major: O, minor: 1 }, max: { major: D, minor: 3 } });
    const plain = meta(jsonText({ pack: { min_format: O, max_format: D } }));
    expect(plain.range).toEqual({ min: { major: O, minor: 0 }, max: { major: D, minor: 0 } });
    const range = plain.range ?? { min: { major: 0, minor: 0 }, max: { major: 0, minor: 0 } };
    expect(formatInRange({ major: D, minor: 0 }, range)).toBe(true);
    expect(formatInRange({ major: D + 1, minor: 0 }, range)).toBe(false);
  });

  it('reads overlays with formats in each form, the filter and the features', () => {
    const read = meta(
      jsonText({
        pack: { pack_format: D, description: '' },
        overlays: {
          entries: [
            { directory: 'msm_old', formats: [O, O + 5] },
            { directory: 'msm_new', formats: { min_inclusive: D, max_inclusive: D } },
            { directory: 'msm_newest', min_format: [D, 1], max_format: D + 10 },
            { formats: D },
          ],
        },
        filter: { block: [{ namespace: 'msm_.*' }, { path: 'recipe/.*', namespace: 'x' }, 3] },
        features: { enabled: ['msm_made_up:soft_feature', 7] },
      }),
    );
    expect(read.overlays).toEqual([
      {
        directory: 'msm_old',
        formats: { min: { major: O, minor: 0 }, max: { major: O + 5, minor: 0 } },
      },
      {
        directory: 'msm_new',
        formats: { min: { major: D, minor: 0 }, max: { major: D, minor: 0 } },
      },
      {
        directory: 'msm_newest',
        formats: { min: { major: D, minor: 1 }, max: { major: D + 10, minor: 0 } },
      },
    ]);
    expect(read.problems).toEqual(['An overlay has no folder named.']);
    expect(read.filter).toEqual([{ namespace: 'msm_.*' }, { namespace: 'x', path: 'recipe/.*' }]);
    expect(read.features).toEqual(['msm_made_up:soft_feature']);
  });

  it('reads a pack.mcmeta with comments and notes them', () => {
    const read = meta(
      `{\n  // MSM made-up note\n  "pack": {"pack_format": ${D}, "description": "x",},\n}`,
    );
    expect(read.packFormat?.major).toBe(D);
    expect(read.lenient).toEqual({ byteOrderMark: false, comments: true, trailingCommas: true });
  });

  it('keeps a field in a form it does not read as a problem, not a refusal', () => {
    const read = meta(
      jsonText({ pack: { pack_format: 'soft', supported_formats: [D, O], description: 'x' } }),
    );
    expect(read.packFormat).toBeNull();
    expect(read.supportedFormats).toBeNull();
    expect(read.range).toBeNull();
    expect(read.problems).toEqual([
      'The pack’s format is not a format number.',
      'The pack’s list of supported formats is not in a form MSM reads.',
    ]);
  });

  it('refuses a file that is not JSON or has no pack section', () => {
    expect(readPackMeta(strToU8('not json'))).toEqual({
      ok: false,
      reason: 'The pack’s pack.mcmeta file is not readable JSON.',
    });
    expect(readPackMeta(strToU8('{"overlays": {}}'))).toEqual({
      ok: false,
      reason: 'The pack’s pack.mcmeta file has no pack section.',
    });
  });

  it('reads single formats and ranges alone', () => {
    expect(packFormatOf([D])).toEqual({ major: D, minor: 0 });
    expect(packFormatOf([D, 2, 3])).toBeNull();
    expect(packFormatOf(-1)).toBeNull();
    expect(packFormatRangeOf([D, O])).toBeNull();
    expect(packFormatRangeOf({ min_inclusive: O })).toBeNull();
  });
});
