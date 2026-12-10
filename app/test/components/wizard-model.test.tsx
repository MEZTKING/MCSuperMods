import type { StarterParameter, TargetFacts } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets, defaultTargetId, targetById, targetFacts } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  defaultRawValues,
  derivedId,
  hasParameters,
  notYetLines,
  pickTargetId,
  showsIdPreview,
  stepErrors,
  targetLabel,
  targetsFor,
  toValues,
  UNGROUPED_STEP_TITLE,
  validateParameter,
  wizardSteps,
} from '../../src/renderer/src/components/wizard/wizard-model';
import { snapshotFixture } from '../helpers/target-with';

/** The built-in target with its hooks, as the version picker looks it up. */
const full = (id: string) => targetById(id)?.target;

const PARAMETERS: StarterParameter[] = [
  {
    id: 'gem_name',
    label: 'Name',
    group: 'A',
    type: 'string',
    default: 'Ruby',
    pattern: '[A-Z][a-z]*',
    maxLength: 8,
  },
  { id: 'loose', label: 'Loose', type: 'boolean', default: false },
  { id: 'count', label: 'Count', group: 'B', type: 'number', default: 2, min: 1, max: 9, step: 1 },
  { id: 'colour', label: 'Colour', group: 'A', type: 'colour', default: '#C41C34' },
  {
    id: 'speed',
    label: 'Speed',
    group: 'B',
    type: 'number',
    default: 0.25,
    min: 0.05,
    max: 1,
    step: 0.05,
  },
  {
    id: 'tier',
    label: 'Tier',
    type: 'choice',
    default: 'iron',
    choices: [
      { value: 'stone', label: 'Stone' },
      { value: 'iron', label: 'Iron' },
    ],
  },
];

const builtIn = builtInTargets.map((bundle) => targetFacts(bundle.target.id) as TargetFacts);
const release = builtIn.find((target) => target.channel === 'release') as TargetFacts;
// No built-in target is a test version since 26.4's release: a fixture one, newest first.
const snapshot = snapshotFixture(release);
const facts = [snapshot, ...builtIn];

describe('wizard model', () => {
  it('builds one step per group in first-appearance order; ungrouped parameters share "Options"', () => {
    const steps = wizardSteps(PARAMETERS);
    expect(steps.map((step) => step.title)).toEqual(['A', UNGROUPED_STEP_TITLE, 'B']);
    expect(steps.map((step) => step.parameters.map((parameter) => parameter.id))).toEqual([
      ['gem_name', 'colour'],
      ['loose', 'tier'],
      ['count', 'speed'],
    ]);
    expect(wizardSteps(undefined)).toEqual([]);
  });

  it('takes the steps of the library wizards from their groups', () => {
    const titles = (id: string) =>
      wizardSteps(libraryStarters.find((starter) => starter.id === id)?.parameters).map(
        (step) => step.title,
      );
    expect(titles('custom_ore')).toEqual(['Ore', 'Drops', 'World']);
    expect(titles('custom-sword')).toEqual(['Sword', 'Stats', 'Recipe']);
    expect(titles('custom_mob')).toEqual(['Mob', 'Behaviour', 'Spawning', 'Variants']);
    expect(hasParameters(libraryStarters.find((starter) => starter.id === 'blank'))).toBe(false);
  });

  it('fills defaults and converts them to the values build receives', () => {
    const raw = defaultRawValues(PARAMETERS);
    expect(raw).toEqual({
      gem_name: 'Ruby',
      loose: false,
      count: '2',
      colour: '#C41C34',
      speed: '0.25',
      tier: 'iron',
    });
    expect(toValues(PARAMETERS, raw)).toEqual({
      gem_name: 'Ruby',
      loose: false,
      count: 2,
      colour: '#c41c34',
      speed: 0.25,
      tier: 'iron',
    });
    // Invalid or missing values fall back to the default, so every id is present.
    expect(toValues(PARAMETERS, { count: 'x', speed: '0.5' })).toMatchObject({
      count: 2,
      speed: 0.5,
      gem_name: 'Ruby',
    });
  });

  it('validates strings: non-empty, pattern on the whole value, maximum length', () => {
    const name = PARAMETERS[0] as StarterParameter;
    expect(validateParameter(name, 'Amber')).toBeNull();
    expect(validateParameter(name, '  ')).toBe('Enter a value.');
    expect(validateParameter(name, 'amber')).toBe('This value does not have the expected form.');
    expect(validateParameter(name, 'Amberxx!')).not.toBeNull();
    expect(validateParameter(name, 'Abcdefghi')).toBe('Use at most 8 characters.');
  });

  it('accepts an empty string only when the pattern accepts it', () => {
    const optional: StarterParameter = {
      id: 'seeds_name',
      label: 'Seeds name',
      type: 'string',
      default: '',
      pattern: '^([A-Z][a-z]*)?$',
    };
    expect(validateParameter(optional, '')).toBeNull();
    expect(validateParameter(optional, undefined)).toBeNull();
    expect(validateParameter(optional, 'Amber')).toBeNull();
    expect(validateParameter(optional, '  ')).toBe('This value does not have the expected form.');
    expect(validateParameter(optional, 'amber')).toBe(
      'This value does not have the expected form.',
    );
    expect(toValues([optional], { seeds_name: '' })).toEqual({ seeds_name: '' });
    const required = PARAMETERS[0] as StarterParameter;
    expect(validateParameter(required, '')).toBe('Enter a value.');
    const unpatterned: StarterParameter = { id: 'x', label: 'X', type: 'string', default: 'a' };
    expect(validateParameter(unpatterned, '')).toBe('Enter a value.');
  });

  it('keeps every library starter string answer required unless its pattern accepts empty', () => {
    const optional: string[] = [];
    for (const starter of libraryStarters) {
      for (const parameter of starter.parameters ?? []) {
        if (parameter.type !== 'string') continue;
        expect(
          validateParameter(parameter, defaultRawValues([parameter])[parameter.id]),
        ).toBeNull();
        const error = validateParameter(parameter, '');
        if (error === null) optional.push(`${starter.id}.${parameter.id}`);
        else expect(error).toBe('Enter a value.');
      }
    }
    // The Wandering merchant's second and third wares may be left empty (B481), and so may the
    // gift it likes (no gifts, B539).
    expect(optional).toEqual([
      expect.stringMatching(/crop.*\.seeds_name$/),
      'wandering-merchant.ware_2',
      'wandering-merchant.ware_3',
      'wandering-merchant.gift',
    ]);
  });

  it('validates numbers: a number, min, max and step', () => {
    const count = PARAMETERS[2] as StarterParameter;
    const speed = PARAMETERS[4] as StarterParameter;
    expect(validateParameter(count, '9')).toBeNull();
    expect(validateParameter(count, '')).toBe('Enter a number.');
    expect(validateParameter(count, 'abc')).toBe('Enter a number.');
    expect(validateParameter(count, '0')).toBe('Enter at least 1.');
    expect(validateParameter(count, '10')).toBe('Enter at most 9.');
    expect(validateParameter(count, '2.5')).toBe('Enter a whole number.');
    expect(validateParameter(speed, '0.35')).toBeNull();
    expect(validateParameter(speed, '0.33')).toBe('Use steps of 0.05.');
  });

  it('validates colours, choices and booleans', () => {
    const [, loose, , colour, , tier] = PARAMETERS as [
      StarterParameter,
      StarterParameter,
      StarterParameter,
      StarterParameter,
      StarterParameter,
      StarterParameter,
    ];
    expect(validateParameter(colour, '#00ff00')).toBeNull();
    expect(validateParameter(colour, 'green')).toBe('Enter a colour as #rrggbb.');
    expect(validateParameter(tier, 'stone')).toBeNull();
    expect(validateParameter(tier, 'gold')).toBe('Choose one of the options.');
    expect(validateParameter(loose, true)).toBeNull();
    expect(validateParameter(loose, 'yes')).toBe('Choose yes or no.');
    expect(
      stepErrors(PARAMETERS, { ...defaultRawValues(PARAMETERS), count: '0', tier: 'x' }),
    ).toEqual({
      count: 'Enter at least 1.',
      tier: 'Choose one of the options.',
    });
  });

  it('previews the id a name derives (ADR 0040 D2)', () => {
    expect(derivedId('Ruby')).toBe('ruby');
    expect(derivedId('Ruby Golem')).toBe('ruby_golem');
    expect(derivedId(' Blue  Topaz ')).toBe('blue_topaz');
    expect(derivedId("Dragon's Tooth")).toBe('dragons_tooth');
    expect(showsIdPreview(PARAMETERS[0] as StarterParameter)).toBe(true);
    expect(showsIdPreview(PARAMETERS[3] as StarterParameter)).toBe(false);
  });

  it('offers the targets a starter supports and preselects a release target', () => {
    const mob = libraryStarters.find((starter) => starter.id === 'custom_mob') ?? null;
    expect(targetsFor(null, facts)).toEqual(facts);
    // Mobs need a Fabric target, with or without GeckoLib (ADR 0072 D6).
    expect(targetsFor(mob, facts).every((target) => target.fabric !== undefined)).toBe(true);
    expect(pickTargetId(facts, snapshot.id)).toBe(snapshot.id);
    expect(pickTargetId(facts, 'mc-unknown')).toBe(release.id);
    expect(pickTargetId([], 'mc-unknown')).toBe('mc-unknown');
    expect(targetLabel(snapshot)).toBe(`Minecraft ${snapshot.mcVersion} (snapshot)`);
    expect(targetLabel(release)).toBe(`Minecraft ${release.mcVersion}`);
  });

  it('says what each version does not have yet, from its facts (ADR 0149 D5)', () => {
    for (const target of builtIn) {
      const hooks = full(target.id);
      const java = hooks?.loadJavaProject !== undefined || hooks?.javaProject !== undefined;
      expect(notYetLines(target, full), target.id).toEqual([
        ...(target.paper === undefined ? ['Paper server plugins: not yet for this version'] : []),
        ...(java ? [] : ['Export as a Java project: not yet for this version']),
        ...(target.geckolib === undefined ? ['GeckoLib models: not yet for this version'] : []),
      ]);
    }
    // The version new mods start on has none of the three yet; another version has them all.
    const start = builtIn.find((target) => target.id === defaultTargetId) as TargetFacts;
    expect(notYetLines(start, full)).toEqual([
      'Paper server plugins: not yet for this version',
      'Export as a Java project: not yet for this version',
      'GeckoLib models: not yet for this version',
    ]);
    expect(builtIn.some((target) => notYetLines(target, full).length === 0)).toBe(true);
    // Facts alone (no lookup) leave the Java project out, as for a plugin's target.
    const withJava = builtIn.find(
      (target) => !notYetLines(target, full).some((line) => line.startsWith('Export')),
    );
    if (withJava !== undefined) {
      expect(notYetLines(withJava)).toContain('Export as a Java project: not yet for this version');
    }
    expect(notYetLines(snapshot, full)).toContain(
      'Export as a Java project: not yet for this version',
    );
  });
});
