/**
 * What a rule book's Paper script reads against the Rules profile (B1106b): the profile
 * (`api/rules-script-profile.json`) is what a Paper server's script host has, and the host
 * refuses a whole book at its first event when the book reads anything else. So every member a
 * Paper script reads on its event object must be in the profile, on the real path: the book
 * expanded and lowered as an export does, its Paper script read from the overlay.
 *
 * B1106 found a rule on a player eating a golden apple (`fixtures/sample-rules-paper`, book
 * `rules/events`, rule `ate`): its Paper script read `e.item.id`, the profile gave
 * `PlayerAteEvent` only `player`, and the server left the whole book out.
 */
import { readFileSync } from 'node:fs';
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  PAPER_EVENT_TYPES,
  paperScriptOutsideProfile,
  RULES_SCRIPT_PROFILE,
  type RulesScriptProfile,
} from '../src/compile/paper-reads';
import { compileOverlays, expandRules, lowerRuleBook } from '../src/node';
import { applyPatches, book, PROJECT } from './support';

const [first] = builtInTargets;
if (first === undefined) throw new Error('no built-in target');
const target = first.target;

const API = JSON.parse(
  readFileSync(new URL('../../scripting/api/script-api-v1.json', import.meta.url), 'utf8'),
) as {
  events: Record<string, { type: string }>;
  types: Record<string, { extends?: string }>;
};

const OVERLAY = 'msm/demo/paper/rules';
const SIDECAR = `${OVERLAY}/rules.json`;
const PAPER_SCRIPT = `${OVERLAY}/script/rules.ts`;

const text = (file: OutputFile | undefined): string =>
  file === undefined ? '' : new TextDecoder().decode(file.contents as Uint8Array);

/** The book expanded and lowered as an export does, by path. */
function lowered(rules: Json[]): Map<string, OutputFile> {
  const all = [...PROJECT, book(rules)];
  const result = expandRules({ elements: all, target });
  expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
  const expanded = applyPatches(all, result.patches).find((e) => e.id === 'demo:rules');
  if (expanded === undefined) throw new Error('no book');
  return new Map(lowerRuleBook(expanded, target).map((file) => [file.path, file]));
}

const EAT_AND_SLEEP: Json[] = [
  {
    do: [{ command: ['tag @s add ate'], step: 'run_command' }],
    key: 'ate',
    when: { subject: 'minecraft:golden_apple', trigger: 'player_ate' },
  },
  {
    do: [{ command: ['tag @s add slept'], step: 'run_command' }],
    key: 'slept',
    when: { trigger: 'player_slept' },
  },
];

describe('a Paper script reads only what the Paper host has (B1106b)', () => {
  it('runs a rule on eating one food on Paper, and the profile has the eaten item', () => {
    const files = lowered(EAT_AND_SLEEP);
    const sidecar = files.get(SIDECAR)?.contents as JsonObject;
    expect((sidecar.rules as JsonObject[]).map((rule) => [rule.key, rule.paper])).toEqual([
      ['ate', 'script'],
      ['slept', 'script'],
    ]);
    const script = text(files.get(PAPER_SCRIPT));
    expect(script).toContain('e.item.id !== "minecraft:golden_apple"');
    expect(paperScriptOutsideProfile(script.split('\n'))).toEqual(new Map());
  });

  it("names each event type as script-api-v1.json does, for the profile's 23 events", () => {
    expect(Object.keys(PAPER_EVENT_TYPES).sort()).toEqual([...RULES_SCRIPT_PROFILE.events].sort());
    for (const [event, type] of Object.entries(PAPER_EVENT_TYPES)) {
      expect(API.events[event]?.type, event).toBe(type);
      expect(API.types[type]?.extends, type).toBe('GameEvent');
    }
    expect(API.types.ActionEvent?.extends).toBe('GameEvent');
  });
});

/** The committed profile without `Type.member`. */
function without(type: string, member: string): RulesScriptProfile {
  return {
    ...RULES_SCRIPT_PROFILE,
    members: {
      ...RULES_SCRIPT_PROFILE.members,
      [type]: (RULES_SCRIPT_PROFILE.members[type] ?? []).filter((name) => name !== member),
    },
  };
}

describe('the safety net: a rule reading beyond the profile is left out by name (B1106b)', () => {
  const overlay = (rules: Json[], profile: RulesScriptProfile) => {
    const all = [...PROJECT, book(rules)];
    return compileOverlays([book(rules)], all, target, profile).get('demo:rules');
  };

  it('leaves out only the rule that reads it, with a plain reason, and keeps the rest of the book', () => {
    const result = overlay(EAT_AND_SLEEP, without('PlayerAteEvent', 'item'));
    const rows = (result?.sidecar.rules ?? []) as JsonObject[];
    expect(rows.map((row) => [row.key, row.paper, row.fabric, row.needs])).toEqual([
      [
        'ate',
        'left_out',
        'script',
        "This rule needs MSM's Fabric mod: it reads PlayerAteEvent.item, which a Paper server does not have yet.",
      ],
      ['slept', 'script', 'script', "This rule needs MSM's Fabric mod or a Paper server."],
    ]);
    const script = (result?.script ?? []).join('\n');
    expect(script).toContain('// rule:slept');
    expect(script).not.toContain('// rule:ate');
    expect(script).not.toContain('player.ate');
    expect(
      paperScriptOutsideProfile(result?.script ?? [], without('PlayerAteEvent', 'item')),
    ).toEqual(new Map());
  });

  it('changes nothing with the committed profile, and nothing of Fabric with a smaller one', () => {
    const whole = overlay(EAT_AND_SLEEP, RULES_SCRIPT_PROFILE);
    expect(((whole?.sidecar.rules ?? []) as JsonObject[]).map((row) => row.paper)).toEqual([
      'script',
      'script',
    ]);
    expect(whole?.script?.join('\n')).toContain('// rule:ate');
    // Fabric's files are lowered from the expansion, which the profile never reaches.
    const fabric = lowered(EAT_AND_SLEEP);
    expect(text(fabric.get('msm/demo/script/rules/rules.ts'))).toContain('// rule:ate');
  });

  it("reads a handler's head as every rule's of it, and its own lines as one rule's", () => {
    const lines = [
      'import { msm } from "msm:runtime";',
      'const commandArgs = (e: object): { [name: string]: unknown } => {',
      '  return (e as { args?: unknown }).args as { [name: string]: unknown };',
      '};',
      '// When a player eats.',
      'msm.events.on("player.ate", (e) => {',
      '  if (e.item.id !== "minecraft:golden_apple") return;',
      '  const world = e.world;',
      '  // A rule that says e.g. this.',
      '  rule("a", () => { // rule:a',
      '    world.runCommand("say e.g. hello"); // rule:a',
      '  }); // rule:a',
      '  rule("b", () => { // rule:b',
      '  }); // rule:b',
      '});',
      'msm.events.on("block.interact", (e) => {',
      '  const world = e.world;',
      '  rule("c", () => { // rule:c',
      '    e.cancel(); // rule:c',
      '  }); // rule:c',
      '  rule("d", () => { // rule:d',
      '    e.hand; // rule:d',
      '  }); // rule:d',
      '});',
      'msm.events.on("block.step", (e) => {',
      '  rule("e", () => { // rule:e',
      '  }); // rule:e',
      '});',
      'msm.actions.define("demo:handler", (e) => {',
      '  const here = e.pos;',
      '  const player = e.player;',
      '  rule("f", () => { // rule:f',
      '    e.entity; // rule:f',
      '  }); // rule:f',
      '});',
    ];
    const smaller = without('BlockInteractEvent', 'cancel');
    expect([...paperScriptOutsideProfile(lines, without('PlayerAteEvent', 'item'))]).toEqual([
      ['a', 'PlayerAteEvent.item'],
      ['b', 'PlayerAteEvent.item'],
      ['e', 'the event "block.step"'],
      ['f', 'ActionEvent.entity'],
    ]);
    expect([...paperScriptOutsideProfile(lines, smaller)]).toEqual([
      ['c', 'BlockInteractEvent.cancel'],
      ['e', 'the event "block.step"'],
      ['f', 'ActionEvent.entity'],
    ]);
  });
});
