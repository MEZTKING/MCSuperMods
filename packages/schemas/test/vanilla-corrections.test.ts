import { readdirSync, readFileSync } from 'node:fs';
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  applyVanillaCorrections,
  createSchemaIndex,
  isVersionInRange,
  memberStructs,
  parseVanillaMcdocSymbols,
  type RawMcdocType,
  type RawStructType,
  VANILLA_FIELD_CORRECTIONS,
  VANILLA_MEMBER_CORRECTIONS,
  type VanillaFieldCorrection,
  type VanillaMcdocSymbols,
  validateJson,
} from '../src/index';

/**
 * ADR 0148 D5 and ADR 0158 A3: the named corrections to the vendored vanilla-mcdoc. Each entry
 * must still be needed: once every vendored export has the change itself, the entry is stale and
 * is removed at that sync. The vendored exports are read by path (this package cannot depend on
 * `@msm/targets`).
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

/** The member a correction names, in `symbols`. */
const memberOf = (
  symbols: VanillaMcdocSymbols,
  registry: string,
  key: string,
): RawMcdocType | undefined => symbols.dispatchers[registry]?.[key];

/** Whether the export lacks the correction's field where the correction puts it. */
function lacksField(symbols: VanillaMcdocSymbols, correction: VanillaFieldCorrection): boolean {
  if (correction.struct !== undefined) {
    const struct = symbols.mcdoc[correction.struct];
    return struct?.kind === 'struct' && !pairKeys(struct).includes(correction.field);
  }
  const { registry, key } = correction.member ?? { registry: '', key: '' };
  const member = memberOf(symbols, registry, key);
  if (member === undefined) return true;
  const structs = memberStructs(member, correction.until);
  return (
    structs.length > 0 && structs.every((struct) => !pairKeys(struct).includes(correction.field))
  );
}

const errorsOf = (data: Json, node: Parameters<typeof validateJson>[1]) =>
  validateJson(data, node).filter((problem) => problem.severity === 'error');

it('finds the built-in targets', () => {
  expect(TARGETS.length).toBeGreaterThanOrEqual(2);
});

it('names its evidence, one place and a gate for every entry', () => {
  for (const correction of VANILLA_FIELD_CORRECTIONS) {
    expect(correction.evidence.length).toBeGreaterThan(20);
    expect((correction.struct === undefined) !== (correction.member === undefined)).toBe(true);
    const gates = [correction.since, correction.until].filter((gate) => gate !== undefined);
    expect(gates.length).toBeGreaterThan(0);
    for (const gate of gates) expect(gate).toMatch(/^\d+\.\d+(\.\d+)?$/);
  }
  for (const correction of VANILLA_MEMBER_CORRECTIONS) {
    expect(correction.evidence.length).toBeGreaterThan(20);
    expect(correction.until).toMatch(/^\d+\.\d+(\.\d+)?$/);
    expect(correction.key).not.toContain(':');
  }
});

describe.each(TARGETS)('vanilla corrections on %s', (mcVersion, path) => {
  const vendored = readVendored(path);
  const corrected = applyVanillaCorrections(vendored);

  it('is still needed: the vendored export lacks every corrected field and member', () => {
    for (const correction of VANILLA_FIELD_CORRECTIONS) {
      if (correction.struct !== undefined)
        expect(vendored.mcdoc[correction.struct]?.kind, correction.struct).toBe('struct');
      expect(
        lacksField(vendored, correction),
        `${correction.struct ?? correction.member?.key} already has ${correction.field}: remove the correction`,
      ).toBe(true);
    }
    for (const correction of VANILLA_MEMBER_CORRECTIONS) {
      expect(vendored.dispatchers[correction.registry], correction.registry).toBeDefined();
      expect(
        memberOf(vendored, correction.registry, correction.key),
        `${correction.registry} already has ${correction.key}: remove the correction`,
      ).toBeUndefined();
    }
  });

  it('adds every field and member, in place, without changing the vendored symbols', () => {
    for (const correction of VANILLA_FIELD_CORRECTIONS) {
      expect(lacksField(corrected, correction), correction.field).toBe(false);
      expect(lacksField(vendored, correction), correction.field).toBe(true);
      if (correction.struct === undefined || correction.before === undefined) continue;
      const keys = pairKeys(corrected.mcdoc[correction.struct] as RawStructType);
      expect(keys.indexOf(correction.field) + 1).toBe(keys.indexOf(correction.before));
    }
    for (const correction of VANILLA_MEMBER_CORRECTIONS) {
      expect(memberOf(corrected, correction.registry, correction.key)).toBeDefined();
      expect(memberOf(vendored, correction.registry, correction.key)).toBeUndefined();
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
    const whole: Json = {
      adult_sounds: sounds('wolf', true),
      baby_sounds: sounds('baby_wolf', true),
    };
    const noStep: Json = {
      adult_sounds: sounds('wolf', false),
      baby_sounds: sounds('baby_wolf', false),
    };
    const missing = errorsOf(noStep, node).map((problem) => problem.path);
    const since = VANILLA_FIELD_CORRECTIONS[0]?.since;
    const both = ['/adult_sounds/step_sound', '/baby_sounds/step_sound'];
    // Before the field's gate (an older target) it is unknown, so a variant names none; the
    // oldest target from the gate on (on WolfSounds) needs it, and one on OptionalWolfSounds
    // takes it either way.
    if (!isVersionInRange(mcVersion, since)) {
      // The variant's shape is another there; the correction adds nothing it could ask for.
      expect(missing.filter((path) => path.endsWith('/step_sound'))).toEqual([]);
      return;
    }
    expect(errorsOf(whole, node)).toEqual([]);
    const oldestFromGate = TARGETS.find(([version]) => isVersionInRange(version, since))?.[0];
    if (mcVersion === oldestFromGate) expect(missing).toEqual(both);
    else expect([[], both]).toContainEqual(missing);
  });

  it('checks a special crafting recipe with its book category only before the gate', () => {
    const index = createSchemaIndex(vendored, { mcVersion });
    const node = index.resolveSchemaRef('resource:recipe');
    const categories = VANILLA_FIELD_CORRECTIONS.filter((one) => one.member !== undefined);
    expect(categories.length).toBe(12);
    for (const correction of categories) {
      const type = `minecraft:${correction.member?.key}`;
      const paths = errorsOf({ type, category: 'misc' }, node).map((problem) => problem.path);
      if (isVersionInRange(mcVersion, undefined, correction.until)) expect(paths, type).toEqual([]);
      else expect(paths, type).not.toEqual([]);
    }
  });

  it('checks a configured feature of a type with no config only before the gate', () => {
    const index = createSchemaIndex(vendored, { mcVersion });
    const ref = index.dispatcherKeys('minecraft:resource').includes('worldgen/configured_feature')
      ? 'resource:worldgen/configured_feature'
      : 'resource:worldgen/feature';
    const node = index.resolveSchemaRef(ref);
    expect(VANILLA_MEMBER_CORRECTIONS.length).toBe(17);
    for (const correction of VANILLA_MEMBER_CORRECTIONS) {
      const type = `minecraft:${correction.key}`;
      const errors = errorsOf({ type, config: {} }, node);
      if (isVersionInRange(mcVersion, undefined, correction.until))
        expect(errors, type).toEqual([]);
      else expect(errors.length, type).toBeGreaterThan(0);
    }
  });
});

describe('applyVanillaCorrections (synthetic export)', () => {
  const struct = (keys: string[]): RawStructType => ({
    kind: 'struct',
    fields: keys.map((key) => ({ kind: 'pair', key, type: { kind: 'string' } })),
  });
  const literal = (value: string) => ({
    kind: 'literal' as const,
    value: { kind: 'string', value },
  });

  it('adds a required field gated by since, before the named field', () => {
    const symbols: VanillaMcdocSymbols = {
      ref: 'x',
      mcdoc: { '::a::S': struct(['a', 'z']) },
      dispatchers: {},
    };
    const out = applyVanillaCorrections(
      symbols,
      [
        {
          struct: '::a::S',
          field: 'm',
          type: { kind: 'string' },
          optional: false,
          since: '2.0',
          before: 'z',
          evidence: 'synthetic',
        },
      ],
      [],
    );
    const added = (out.mcdoc['::a::S'] as RawStructType).fields[1];
    expect(added).toMatchObject({ key: 'm', kind: 'pair' });
    expect(added && 'optional' in added).toBe(false);
    expect(added?.attributes?.[0]?.name).toBe('since');
    const data: Json = { a: 'x', z: 'y' };
    const check = (mcVersion: string) =>
      errorsOf(data, createSchemaIndex(out, { mcVersion }).resolveSchemaRef('::a::S'));
    expect(check('1.0')).toEqual([]);
    expect(check('2.0').length).toBe(1);
  });

  it("adds a field gated by until to a dispatcher member's struct, union or absence", () => {
    const union: RawMcdocType = {
      kind: 'union',
      members: [
        { ...struct([]), attributes: [{ name: 'until', value: literal('2.0') }] },
        { ...struct(['n']), attributes: [{ name: 'since', value: literal('3.0') }] },
      ],
    };
    const symbols: VanillaMcdocSymbols = {
      ref: 'x',
      mcdoc: {
        '::a::Top': {
          kind: 'struct',
          fields: [
            { kind: 'pair', key: 'type', type: { kind: 'string' } },
            {
              kind: 'spread',
              type: {
                kind: 'dispatcher',
                registry: 'a:kind',
                parallelIndices: [{ kind: 'dynamic', accessor: ['type'] }],
              },
            },
          ],
        },
      },
      dispatchers: { 'a:kind': { plain: struct([]), both: union, '%unknown': struct([]) } },
    };
    const corrections = ['plain', 'both', 'gone'].map(
      (key): VanillaFieldCorrection => ({
        member: { registry: 'a:kind', key },
        field: 'c',
        type: { kind: 'string' },
        optional: true,
        until: '3.0',
        evidence: 'synthetic',
      }),
    );
    const out = applyVanillaCorrections(symbols, corrections, []);
    expect(symbols.dispatchers['a:kind']?.gone).toBeUndefined();
    const check = (mcVersion: string, type: string) =>
      errorsOf({ type, c: 'x' }, createSchemaIndex(out, { mcVersion }).resolveSchemaRef('::a::Top'))
        .length;
    for (const type of ['plain', 'both', 'gone']) expect(check('1.0', type), type).toBe(0);
    // From 3.0 on the field is unknown again; `gone` falls back to `%unknown`.
    for (const type of ['plain', 'gone']) expect(check('3.0', type), type).toBe(1);
    // The union's struct from the gate on (since 3.0) is left alone.
    const both = out.dispatchers['a:kind']?.both as { members: RawStructType[] } | undefined;
    const second = both?.members[1];
    expect(pairKeys(second as RawStructType)).toEqual(['n']);
  });

  it('adds a dispatcher member gated by until, and leaves one the export has', () => {
    const symbols: VanillaMcdocSymbols = {
      ref: 'x',
      mcdoc: {},
      dispatchers: { 'a:config': { kept: struct(['k']) } },
    };
    const out = applyVanillaCorrections(
      symbols,
      [],
      [
        { registry: 'a:config', key: 'old', type: struct([]), until: '2.0', evidence: 'synthetic' },
        {
          registry: 'a:config',
          key: 'kept',
          type: struct([]),
          until: '2.0',
          evidence: 'synthetic',
        },
        { registry: 'a:none', key: 'old', type: struct([]), until: '2.0', evidence: 'synthetic' },
      ],
    );
    expect(out.dispatchers['a:config']?.kept).toBe(symbols.dispatchers['a:config']?.kept);
    expect(out.dispatchers['a:none']).toBeUndefined();
    expect(symbols.dispatchers['a:config']?.old).toBeUndefined();
    expect(createSchemaIndex(out, { mcVersion: '1.0' }).dispatcherKeys('a:config')).toEqual([
      'kept',
      'old',
    ]);
    expect(createSchemaIndex(out, { mcVersion: '2.0' }).dispatcherKeys('a:config')).toEqual([
      'kept',
    ]);
  });

  it('skips a missing struct and leaves the symbols as they were', () => {
    const symbols: VanillaMcdocSymbols = { ref: 'x', mcdoc: {}, dispatchers: {} };
    expect(applyVanillaCorrections(symbols)).toBe(symbols);
  });
});
