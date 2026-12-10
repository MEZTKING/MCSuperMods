import { readdirSync, readFileSync } from 'node:fs';
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  applyVanillaCorrections,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RawStructType,
  VANILLA_FIELD_CORRECTIONS,
  type VanillaMcdocSymbols,
  validateJson,
} from '../src/index';

/**
 * ADR 0148 D5: the named field corrections to the vendored vanilla-mcdoc. Each entry must still be
 * needed: once a vendored export has the field itself, the entry is stale and is removed at that
 * sync. The vendored exports are read by path (this package cannot depend on `@msm/targets`).
 */

const TARGETS_DIR = new URL('../../targets/', import.meta.url);
const TARGETS: (readonly [string, string])[] = readdirSync(TARGETS_DIR)
  .filter((name) => name.startsWith('mc-'))
  .sort()
  .map((name) => [name.slice('mc-'.length), `${name}/vendor/vanilla-mcdoc/symbols.json`] as const);

const readVendored = (path: string): VanillaMcdocSymbols =>
  parseVanillaMcdocSymbols(JSON.parse(readFileSync(new URL(path, TARGETS_DIR), 'utf8')));

const pairKeys = (type: RawStructType): string[] =>
  type.fields.flatMap((field) =>
    field.kind === 'pair' && typeof field.key === 'string' ? [field.key] : [],
  );

it('finds the built-in targets', () => {
  expect(TARGETS.length).toBeGreaterThanOrEqual(2);
});

it('names its evidence and a since gate for every entry', () => {
  for (const correction of VANILLA_FIELD_CORRECTIONS) {
    expect(correction.evidence.length).toBeGreaterThan(20);
    expect(correction.since).toMatch(/^\d+\.\d+(\.\d+)?$/);
  }
});

describe.each(TARGETS)('vanilla corrections on %s', (mcVersion, path) => {
  const vendored = readVendored(path);

  it('is still needed: the vendored struct lacks every corrected field', () => {
    for (const correction of VANILLA_FIELD_CORRECTIONS) {
      const struct = vendored.mcdoc[correction.struct];
      expect(struct?.kind, correction.struct).toBe('struct');
      expect(
        pairKeys(struct as RawStructType),
        `${correction.struct} already has ${correction.field}: remove the correction`,
      ).not.toContain(correction.field);
    }
  });

  it('adds every field, in place, without changing the vendored symbols', () => {
    const corrected = applyVanillaCorrections(vendored);
    for (const correction of VANILLA_FIELD_CORRECTIONS) {
      const keys = pairKeys(corrected.mcdoc[correction.struct] as RawStructType);
      expect(keys).toContain(correction.field);
      if (correction.before !== undefined) {
        expect(keys.indexOf(correction.field) + 1).toBe(keys.indexOf(correction.before));
      }
      expect(pairKeys(vendored.mcdoc[correction.struct] as RawStructType)).not.toContain(
        correction.field,
      );
    }
    expect(applyVanillaCorrections(corrected)).toBe(corrected);
  });

  it('checks a wolf sound variant with step_sound through the merged index', () => {
    const index = createSchemaIndex(vendored, { mcVersion });
    const node = index.resolveSchemaRef('resource:wolf_sound_variant');
    const sounds = (who: string, step: boolean): Json => ({
      ambient_sound: `minecraft:entity.${who}.ambient`,
      death_sound: `minecraft:entity.${who}.death`,
      growl_sound: `minecraft:entity.${who}.growl`,
      hurt_sound: `minecraft:entity.${who}.hurt`,
      pant_sound: `minecraft:entity.${who}.pant`,
      ...(step ? { step_sound: `minecraft:entity.${who}.step` } : {}),
      whine_sound: `minecraft:entity.${who}.whine`,
    });
    const errors = (data: Json) =>
      validateJson(data, node).filter((problem) => problem.severity === 'error');
    const whole: Json = {
      adult_sounds: sounds('wolf', true),
      baby_sounds: sounds('baby_wolf', true),
    };
    expect(errors(whole)).toEqual([]);
    const noStep: Json = {
      adult_sounds: sounds('wolf', false),
      baby_sounds: sounds('baby_wolf', false),
    };
    const missing = errors(noStep).map((problem) => problem.path);
    // The oldest target (on WolfSounds) needs it; one on OptionalWolfSounds takes it either way.
    if (mcVersion === TARGETS[0]?.[0])
      expect(missing).toEqual(['/adult_sounds/step_sound', '/baby_sounds/step_sound']);
    else
      expect([[], ['/adult_sounds/step_sound', '/baby_sounds/step_sound']]).toContainEqual(missing);
  });
});

describe('applyVanillaCorrections (synthetic export)', () => {
  const struct = (keys: string[]): RawStructType => ({
    kind: 'struct',
    fields: keys.map((key) => ({ kind: 'pair', key, type: { kind: 'string' } })),
  });

  it('adds a required field gated by since, before the named field', () => {
    const symbols: VanillaMcdocSymbols = {
      ref: 'x',
      mcdoc: { '::a::S': struct(['a', 'z']) },
      dispatchers: {},
    };
    const out = applyVanillaCorrections(symbols, [
      {
        struct: '::a::S',
        field: 'm',
        type: { kind: 'string' },
        optional: false,
        since: '2.0',
        before: 'z',
        evidence: 'synthetic',
      },
    ]);
    const added = (out.mcdoc['::a::S'] as RawStructType).fields[1];
    expect(added).toMatchObject({ key: 'm', kind: 'pair' });
    expect(added && 'optional' in added).toBe(false);
    expect(added?.attributes?.[0]?.name).toBe('since');
    const data: Json = { a: 'x', z: 'y' };
    const check = (mcVersion: string) =>
      validateJson(data, createSchemaIndex(out, { mcVersion }).resolveSchemaRef('::a::S')).filter(
        (problem) => problem.severity === 'error',
      );
    expect(check('1.0')).toEqual([]);
    expect(check('2.0').length).toBe(1);
  });

  it('skips a missing struct and leaves the symbols as they were', () => {
    const symbols: VanillaMcdocSymbols = { ref: 'x', mcdoc: {}, dispatchers: {} };
    expect(applyVanillaCorrections(symbols)).toBe(symbols);
  });
});
