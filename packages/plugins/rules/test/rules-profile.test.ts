/**
 * The Rules profile (ADR 0144 D3; B1097): the Script API globals, members and events the Rules
 * compiler can emit in a rule that runs on a Paper server, written to
 * `api/rules-script-profile.json`. The Paper runtime's script host implements exactly these and
 * `engine-paper`'s `RulesProfileContractTest` reads the file by its path.
 *
 * Every trigger, step, condition and value that runs on Paper is compiled in each allowed shape:
 * its sample (`samples.ts`), then each blank changed one at a time (every "who", every place,
 * every choice, readings in its numbers and texts, optional blanks left out), on a set of
 * triggers with different actors and places, and each trigger with and without a wait. Rules
 * that do not run on Paper (`ruleRoutes`) or do not compile are left out. The one script is
 * type-checked against the Script API typings, and every property it reads on a Script API type
 * is recorded by the declaring type as `script-api-v1.json` names it (`msm` for the global's own
 * members, dotted for its namespaces). `UPDATE_GOLDENS=1` rewrites the file; a plain run fails on
 * a difference, so a compiler change that emits a new member fails here until the profile (and
 * the Paper host) have it.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  CONDITIONS,
  compileRuleBook,
  PLACES,
  ruleRoutes,
  type SlotSpec,
  STEPS,
  TRIGGERS,
  VALUES,
  WHO,
} from '../src';
import { SAMPLES } from './samples';
import { book, golden, PROJECT } from './support';

const [bundle] = builtInTargets;
const PROFILE_URL = new URL('../api/rules-script-profile.json', import.meta.url);
const API = JSON.parse(
  readFileSync(new URL('../../scripting/api/script-api-v1.json', import.meta.url), 'utf8'),
) as {
  types: Record<string, { members: Record<string, unknown> }>;
  globals: Record<string, { members: Record<string, { kind: string; members?: object }> }>;
  events: Record<string, unknown>;
  functions: Record<string, unknown>;
};
const TYPINGS = readFileSync(
  new URL('../../scripting/api/msm-runtime.d.ts', import.meta.url),
  'utf8',
);

// The first TypeScript program build is slow, more so with the whole monorepo's tests at once.
const TIMEOUT_MS = 180_000;

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The first object of `owner` (deeply) whose `field` is `id`. */
function findPart(owner: Json | undefined, field: string, id: string): JsonObject | undefined {
  if (Array.isArray(owner)) {
    for (const entry of owner) {
      const found = findPart(entry, field, id);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isObject(owner)) return undefined;
  if (owner[field] === id) return owner;
  for (const value of Object.values(owner)) {
    const found = findPart(value, field, id);
    if (found !== undefined) return found;
  }
  return undefined;
}

const sampleRules = (name: string): Json[] =>
  SAMPLES.find((sample) => sample.name === name)?.rules ?? [];

/** Counters every sample declares, once each. */
const COUNTERS: Json[] = [
  ...new Map(
    SAMPLES.flatMap((sample) => sample.counters ?? []).map((counter) => [
      JSON.stringify(counter),
      counter,
    ]),
  ).values(),
];

/** The `when` of each trigger, from its sample, with vanilla subjects where the sample's is ours. */
function whenOf(trigger: string): JsonObject {
  const first = sampleRules(`trigger-${trigger}`)[0];
  const when: JsonObject =
    isObject(first) && isObject(first.when) ? { ...first.when } : { trigger };
  if (trigger === 'player_picked_up') when.subject = 'minecraft:diamond';
  return when;
}

/** A vanilla subject of each sort an `any_` or player trigger may name (B1106b). */
const VANILLA_SUBJECTS: Readonly<Record<string, string>> = {
  advancement: 'minecraft:story/mine_stone',
  block: 'minecraft:stone',
  item: 'minecraft:golden_apple',
  mob: 'minecraft:zombie',
};

/**
 * The `when` of a trigger whose subject is optional both with and without one (B1106b): a
 * subject adds a filter that reads the event (`e.item.id` on eating one food), which a sample
 * without one never compiled, so the profile missed it.
 */
function whensOf(trigger: string): JsonObject[] {
  const when = whenOf(trigger);
  const entry = TRIGGERS.find((candidate) => candidate.id === trigger);
  if (entry?.subjectOptional !== true) return [when];
  const without = { ...when };
  delete without.subject;
  const subject = when.subject ?? VANILLA_SUBJECTS[entry.subject];
  return subject === undefined ? [without] : [without, { ...when, subject }];
}

/** Triggers with different actors, places and timings, on which every part is tried. */
const CONTEXTS: JsonObject[] = [
  whenOf('player_joined'),
  whenOf('player_left'),
  whenOf('player_died'),
  whenOf('player_chatted'),
  whenOf('world_every'),
  whenOf('explosion'),
  whenOf('any_block_broken'),
  whenOf('any_mob_hurt'),
  whenOf('any_mob_died'),
  whenOf('any_mob_used'),
  whenOf('area_entered'),
  whenOf('one_block_broken'),
  whenOf('game_ended'),
  { subject: 'demo:hello', trigger: 'command_used' },
  { subject: 'demo:warp', trigger: 'command_used' },
  { subject: 'demo:gift', trigger: 'command_used' },
];

/** Readings for number blanks and text pieces, with the readings of what was typed. */
const READINGS: JsonObject[] = VALUES.flatMap((value) => {
  const sample = findPart(sampleRules(`value-${value.id}`), 'value', value.id);
  if (sample === undefined) return [];
  if (value.id !== 'command_argument') return [sample];
  return [
    { name: 'friend', value: 'command_argument' },
    { name: 'amount', value: 'command_argument' },
    { axis: 'y', name: 'spot', value: 'command_argument' },
  ];
});

const WHO_SHAPES: Json[] = WHO.map((who) =>
  who.id === 'players_nearby' ? { radius: 8, who: 'players_nearby' } : who.id,
);
const PLACE_SHAPES: Json[] = PLACES.flatMap((place): Json[] => {
  if (place.id === 'player_looking') return [{ distance: 10, place: 'player_looking' }];
  if (place.id === 'offset') {
    return [
      { offset: [0, 1, 0], place: 'offset' },
      { from: 'player', offset: [1, 0, 1], place: 'offset' },
    ];
  }
  return [place.id];
});

/** The part with each blank changed one at a time. */
function shapes(base: JsonObject, slots: readonly SlotSpec[]): JsonObject[] {
  const out: JsonObject[] = [base];
  const withSlot = (name: string, value: Json | undefined): JsonObject => {
    const copy = { ...base };
    if (value === undefined) delete copy[name];
    else copy[name] = value;
    return copy;
  };
  for (const slot of slots) {
    if (slot.optional === true) out.push(withSlot(slot.name, undefined));
    switch (slot.type) {
      case 'who':
        for (const who of WHO_SHAPES) out.push(withSlot(slot.name, who));
        break;
      case 'place':
        for (const place of PLACE_SHAPES) out.push(withSlot(slot.name, place));
        break;
      case 'choice':
        for (const choice of slot.choices ?? []) out.push(withSlot(slot.name, choice.value));
        break;
      case 'number':
      case 'seconds':
      case 'percent':
        for (const reading of READINGS) out.push(withSlot(slot.name, reading));
        break;
      case 'text':
        for (const reading of READINGS) out.push(withSlot(slot.name, ['Hi ', reading]));
        break;
      default:
        break;
    }
  }
  return out;
}

const SAY: JsonObject = { step: 'show_message', text: ['Hi'] };
/** A step every trigger has the place for, with no one to act on. */
const WEATHER: JsonObject = { seconds: 30, step: 'set_weather', weather: 'clear' };

/** Every rule the profile is made from, before the Paper filter. */
function generatedRules(): JsonObject[] {
  const rules: JsonObject[] = [];
  const add = (when: JsonObject, steps: Json[], onlyIf?: JsonObject): void => {
    rules.push({
      do: steps,
      key: `r${rules.length}`,
      ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
      when,
    });
  };
  // Every trigger with its sample's steps, with a wait first, and with readings of its actors.
  for (const trigger of TRIGGERS) {
    const sample = sampleRules(`trigger-${trigger.id}`)[0];
    const steps = isObject(sample) && Array.isArray(sample.do) ? sample.do : [SAY];
    for (const when of whensOf(trigger.id)) {
      add(when, steps);
      add(when, [{ seconds: 1, step: 'wait' }, ...steps, SAY]);
      add(when, [{ seconds: 1, step: 'wait' }, ...steps, WEATHER]);
      for (const who of ['player', 'mob', 'other']) {
        add(when, [{ amount: 1, step: 'heal', who }]);
        add(when, [
          { seconds: 1, step: 'wait' },
          { amount: 1, step: 'heal', who },
        ]);
      }
    }
  }
  // Each step and condition's sample on every trigger as well (B1106b): what a part reads of the
  // event can depend on the trigger (stopping the normal action cancels a click), and a part
  // without a list of triggers is otherwise tried only on the contexts above.
  const everyWhen = TRIGGERS.flatMap((trigger) => whensOf(trigger.id));
  for (const step of STEPS) {
    const base = findPart(sampleRules(`step-${step.id}`), 'step', step.id);
    if (base === undefined) continue;
    const contexts = step.triggers === undefined ? CONTEXTS : step.triggers.flatMap(whensOf);
    for (const shape of shapes(base, step.slots)) {
      for (const when of contexts) add(when, [shape]);
    }
    if (step.triggers === undefined) for (const when of everyWhen) add(when, [base]);
  }
  for (const condition of CONDITIONS) {
    const base = findPart(sampleRules(`condition-${condition.id}`), 'condition', condition.id);
    if (base === undefined) continue;
    const contexts =
      condition.triggers === undefined ? CONTEXTS : condition.triggers.flatMap(whensOf);
    for (const shape of shapes(base, condition.slots)) {
      for (const not of [false, true]) {
        const part = not ? { ...shape, not: true } : shape;
        for (const when of contexts) add(when, [WEATHER], { conditions: [part], match: 'all' });
      }
    }
    for (const when of contexts) {
      add(when, [WEATHER], { conditions: [base, { condition: 'is_day' }], match: 'any' });
    }
    if (condition.triggers === undefined) {
      for (const when of everyWhen) add(when, [WEATHER], { conditions: [base], match: 'all' });
    }
  }
  return rules;
}

const LIB_DIR = dirname(createRequire(import.meta.url).resolve('typescript/lib/lib.es5.d.ts'));
const LIBS = [
  'lib.es5.d.ts',
  'lib.decorators.d.ts',
  'lib.decorators.legacy.d.ts',
  'lib.es2015.core.d.ts',
  'lib.es2015.collection.d.ts',
  'lib.es2015.iterable.d.ts',
  'lib.es2015.generator.d.ts',
  'lib.es2015.promise.d.ts',
  'lib.es2015.proxy.d.ts',
  'lib.es2015.reflect.d.ts',
  'lib.es2015.symbol.d.ts',
  'lib.es2015.symbol.wellknown.d.ts',
  'lib.es2016.array.include.d.ts',
  'lib.es2017.object.d.ts',
  'lib.es2017.string.d.ts',
  'lib.es2018.regexp.d.ts',
];

interface Profile {
  readonly events: string[];
  readonly globals: string[];
  readonly members: Record<string, string[]>;
}

/** The interface of each of the `msm` global's namespaces (`MsmEvents` is `msm.events`). */
const NAMESPACES = new Map<string, string>([
  ['Msm', ''],
  ...Object.entries(API.globals.msm?.members ?? {})
    .filter(([, member]) => member.kind === 'namespace')
    .map(([name]): [string, string] => [
      `Msm${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      `${name}.`,
    ]),
]);

/** The globals, members and events a script names, read through the type checker. */
function profileOf(source: string): { profile: Profile; diagnostics: string[] } {
  const files = new Map<string, ts.SourceFile>();
  for (const name of LIBS) {
    files.set(
      `/lib/${name}`,
      ts.createSourceFile(`/lib/${name}`, readFileSync(join(LIB_DIR, name), 'utf8'), 99),
    );
  }
  const typings = ts.createSourceFile('/types/msm-runtime.d.ts', TYPINGS, 99, true);
  files.set(typings.fileName, typings);
  const script = ts.createSourceFile('/scripts/rules.ts', source, 99, true);
  files.set(script.fileName, script);
  const host: ts.CompilerHost = {
    getSourceFile: (path) => files.get(path),
    getDefaultLibFileName: () => '/lib/lib.es5.d.ts',
    getDefaultLibLocation: () => '/lib/',
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (path) => path,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: (path) => files.has(path),
    readFile: (path) => files.get(path)?.text,
    directoryExists: () => true,
    getDirectories: () => [],
  };
  const program = ts.createProgram({
    rootNames: [...files.keys()],
    options: {
      target: ts.ScriptTarget.ES2018,
      module: ts.ModuleKind.CommonJS,
      strict: true,
      noLib: true,
      noEmit: true,
      types: [],
      skipLibCheck: true,
      ignoreDeprecations: '6.0',
    },
    host,
  });
  const checker = program.getTypeChecker();
  const events = new Set<string>();
  const globals = new Set<string>();
  const members = new Map<string, Set<string>>();
  const record = (type: string, member: string): void => {
    let set = members.get(type);
    if (set === undefined) {
      set = new Set();
      members.set(type, set);
    }
    set.add(member);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (node.moduleSpecifier.text === 'msm:runtime') {
        const bindings = node.importClause?.namedBindings;
        if (bindings !== undefined && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            if (!element.isTypeOnly) globals.add((element.propertyName ?? element.name).text);
          }
        }
      }
    }
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
        globals.add('require');
      }
      const callee = node.expression;
      const [first] = node.arguments;
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === 'on' &&
        first !== undefined &&
        ts.isStringLiteral(first)
      ) {
        const owner = checker.getTypeAtLocation(callee.expression).getSymbol()?.getName();
        if (owner === 'MsmEvents') events.add(first.text);
      }
    }
    if (ts.isPropertyAccessExpression(node)) {
      const symbol = checker.getSymbolAtLocation(node.name);
      for (const declaration of symbol?.declarations ?? []) {
        if (declaration.getSourceFile() !== typings) continue;
        const parent = declaration.parent;
        if (!ts.isInterfaceDeclaration(parent)) continue;
        const type = parent.name.text;
        const namespace = NAMESPACES.get(type);
        if (namespace !== undefined) record('msm', `${namespace}${node.name.text}`);
        else record(type, node.name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(script);
  const diagnostics = [
    ...program.getSyntacticDiagnostics(script),
    ...program.getSemanticDiagnostics(script),
  ].map((diagnostic) => {
    const line = script.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line;
    return `${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')} ${source.split('\n')[line]?.trim()}`;
  });
  const sorted = (set: Set<string>): string[] => [...set].sort();
  return {
    profile: {
      events: sorted(events),
      globals: sorted(globals),
      members: Object.fromEntries(
        [...members.keys()].sort().map((type) => [type, sorted(members.get(type) as Set<string>)]),
      ),
    },
    diagnostics,
  };
}

/**
 * The profile as the formatter of the repository lays it out (2 spaces, objects open, a list on
 * one line when it fits in 100 columns), so `pnpm lint` and a rewrite agree.
 */
function profileText(profile: Profile & { format: number }): string {
  const list = (indent: string, key: string, values: readonly string[]): string => {
    const inline = `${indent}${JSON.stringify(key)}: [${values.map((value) => JSON.stringify(value)).join(', ')}]`;
    if (inline.length + 1 <= 100) return inline;
    const inner = values.map((value) => `${indent}  ${JSON.stringify(value)}`).join(',\n');
    return `${indent}${JSON.stringify(key)}: [\n${inner}\n${indent}]`;
  };
  const members = Object.entries(profile.members)
    .map(([type, names]) => list('    ', type, names))
    .join(',\n');
  return `${[
    '{',
    `${list('  ', 'events', profile.events)},`,
    `  "format": ${profile.format},`,
    `${list('  ', 'globals', profile.globals)},`,
    `  "members": {\n${members}\n  }`,
    '}',
  ].join('\n')}\n`;
}

/** Whether a dotted member path exists under the `msm` global of `script-api-v1.json`. */
function inGlobal(path: string): boolean {
  let level: Record<string, { members?: object }> | undefined = API.globals.msm?.members;
  for (const part of path.split('.')) {
    const member = level?.[part];
    if (member === undefined) return false;
    level = member.members as Record<string, { members?: object }> | undefined;
  }
  return true;
}

describe('the Rules profile (ADR 0144 D3)', () => {
  it(
    'records every global, member and event of the rules that run on Paper',
    async () => {
      if (bundle === undefined) return;
      const generated = generatedRules();
      const routes = ruleRoutes([book(generated, COUNTERS)], PROJECT, bundle.target, 'paper');
      const onPaper = new Set(
        routes.rules.filter((route) => route.paper).map((route) => route.key),
      );
      const kept = generated.filter((rule) => onPaper.has(rule.key as string));
      const result = compileRuleBook(book(kept, COUNTERS), PROJECT, bundle.target);
      const source = (result.script ?? []).join('\n');
      expect(source.length).toBeGreaterThan(0);
      // Every Paper trigger, step, condition and value compiled in at least one rule.
      const compiled = new Set(
        [...source.matchAll(/\/\/ rule:(r\d+)/g)].map((match) => match[1] as string),
      );
      const covered = kept.filter((rule) => compiled.has(rule.key as string));
      const used = JSON.stringify(covered);
      for (const entry of [...TRIGGERS, ...STEPS, ...CONDITIONS, ...VALUES]) {
        if (entry.paper !== true) continue;
        expect(used.includes(`"${entry.id}"`), entry.id).toBe(true);
      }

      const { profile, diagnostics } = profileOf(source);
      expect(diagnostics).toEqual([]);
      const text = profileText({ ...profile, format: 1 });
      const expected = await golden(PROFILE_URL, text);
      if (expected !== null) expect(text).toBe(expected);
    },
    TIMEOUT_MS,
  );

  it('names only what script-api-v1.json has, and the 23 events of ADR 0144 D3', () => {
    const profile = JSON.parse(readFileSync(PROFILE_URL, 'utf8')) as Profile & { format: number };
    expect(profile.format).toBe(1);
    for (const event of profile.events) expect(API.events[event], event).toBeDefined();
    expect(profile.events).toEqual(
      [
        'block.break',
        'block.interact',
        'block.place',
        'command',
        'entity.death',
        'entity.hurt',
        'entity.interact',
        'item.crafted',
        'item.picked_up',
        'item.use',
        'player.advancement',
        'player.ate',
        'player.chat',
        'player.changeDimension',
        'player.join',
        'player.leave',
        'player.respawn',
        'player.slept',
        'player.tick',
        'player.woke',
        'server.started',
        'server.tick',
        'world.explosion',
      ].sort(),
    );
    for (const global of profile.globals) {
      expect(API.globals[global] ?? API.functions[global], global).toBeDefined();
    }
    const missing: string[] = [];
    for (const [type, names] of Object.entries(profile.members)) {
      for (const name of names) {
        const found =
          type === 'msm' ? inGlobal(name) : API.types[type]?.members[name] !== undefined;
        if (!found) missing.push(`${type}.${name}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
