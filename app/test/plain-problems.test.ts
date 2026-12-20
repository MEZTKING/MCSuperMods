/**
 * The plain-language problems table (ADR 0083 D5): every code the Creator flows, Rules and the
 * Very easy Studios can raise has plain words, read from the plugins' own code lists; the
 * words name the thing by its display name and never show an id or a pointer; the fallback and
 * the one-step fixes.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Element, Problem, Project } from '@msm/core';
import { ExportProblemCodes } from '@msm/exporters';
import {
  BLOCK_TYPE_PROBLEM_CODES,
  BLOCKS_ITEMS_PROBLEM_CODES,
  BOAT_PROBLEM_CODES,
  CONTAINER_PROBLEM_CODES,
  CREATIVE_TAB_PROBLEM_CODES,
  DISPLAY_NEEDS_JAR_CODE,
  DISPLAY_PROBLEM_CODES,
  EMITTER_PROBLEM_CODES,
  FLUID_FOG_PROBLEM_CODES,
  FLUID_MIXING_PROBLEM_CODES,
  FLUID_PROBLEM_CODES,
  FURNITURE_PROBLEM_CODES,
  INVENTORY_PROBLEM_CODES,
  PARTICLE_PROBLEM_CODES,
  PLANT2_PROBLEM_CODES,
  PORTAL_OVERLAY_PROBLEM_CODES,
  PORTAL_PROBLEM_CODES,
  SCREEN_NEEDS_JAR_CODE,
  SCREEN_PROBLEM_CODES,
  WEATHERING_PROBLEM_CODES,
} from '@msm/plugin-blocks-items';
import { CONTROLS_PROBLEM_CODES } from '@msm/plugin-controls';
import {
  ENTITIES_CLIENT_NEEDS_JAR_CODE,
  ENTITIES_CLIENT_PROBLEM_CODES,
  ENTITIES_MOB2_PROBLEM_CODES,
  ENTITIES_PROBLEM_CODES,
  ENTITIES_VILLAGER_PROBLEM_CODES,
  VEHICLE_PROBLEM_CODES,
} from '@msm/plugin-entities';
import { RULES_PROBLEM_CODES } from '@msm/plugin-rules';
import { COMMAND_PROBLEM_CODES, GAME_RULE_PROBLEM_CODES } from '@msm/plugin-scripting';
import { COMMAND_BLOCK_PROBLEM_CODES } from '@msm/plugin-structures/validators-command-blocks';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { HUD_PICTURE_MISSING_CODE } from '../src/renderer/src/session/hud-pictures';
import {
  clientPlainProblemsLoaded,
  missingPictureOf,
  NOT_YET_CODES,
  PLAIN_FIX_LABELS,
  PLAIN_PROBLEMS,
  plainProblem,
  plainProblemWords,
  problemThingName,
  removeAtPointer,
  stepPointerOf,
} from '../src/renderer/src/session/plain-problems';
import {
  CONTROLS_NEEDS_JAR_CODE,
  PARTICLE_TEXTURE_MISSING_CODE,
  VEHICLES_NEEDS_JAR_CODE,
} from '../src/renderer/src/session/project-session';
import { RulesSessionProblemCodes } from '../src/renderer/src/session/rules-view';
import { SIGN_GUI_PICTURE_MISSING_CODE } from '../src/renderer/src/session/sign-gui-pictures';
import { notYetWords, withVersionWords } from '../src/renderer/src/session/version-words';

/** The codes a beginner can meet in Very easy, from the plugins' and the session's lists. */
const BEGINNER_CODES: readonly string[] = [
  ...RULES_PROBLEM_CODES,
  ...Object.values(RulesSessionProblemCodes),
  ...BLOCKS_ITEMS_PROBLEM_CODES,
  ...BLOCK_TYPE_PROBLEM_CODES,
  ...PORTAL_PROBLEM_CODES,
  ...PARTICLE_PROBLEM_CODES,
  ...CONTAINER_PROBLEM_CODES,
  ...WEATHERING_PROBLEM_CODES,
  ...INVENTORY_PROBLEM_CODES,
  ...PLANT2_PROBLEM_CODES,
  ...FURNITURE_PROBLEM_CODES,
  ...CREATIVE_TAB_PROBLEM_CODES,
  ...COMMAND_PROBLEM_CODES,
  ...ENTITIES_PROBLEM_CODES,
  // Kept apart by the plugin (B476); worded for Very easy by B480.
  ...ENTITIES_VILLAGER_PROBLEM_CODES,
  ...FLUID_PROBLEM_CODES,
  // Vanilla parity 3 batch 2 (B530, B531, B535; worded by B538).
  ...FLUID_MIXING_PROBLEM_CODES,
  ...BOAT_PROBLEM_CODES,
  ...ENTITIES_MOB2_PROBLEM_CODES,
  ...GAME_RULE_PROBLEM_CODES,
  ...VEHICLE_PROBLEM_CODES,
  ...CONTROLS_PROBLEM_CODES,
  // Command blocks in buildings (B743; worded by B749).
  ...COMMAND_BLOCK_PROBLEM_CODES,
  // The client batch (ADR 0142; B1009's codes, worded by B1016).
  ...SCREEN_PROBLEM_CODES,
  ...DISPLAY_PROBLEM_CODES,
  ...FLUID_FOG_PROBLEM_CODES,
  ...EMITTER_PROBLEM_CODES,
  ...PORTAL_OVERLAY_PROBLEM_CODES,
  ...ENTITIES_CLIENT_PROBLEM_CODES,
  SCREEN_NEEDS_JAR_CODE,
  DISPLAY_NEEDS_JAR_CODE,
  ENTITIES_CLIENT_NEEDS_JAR_CODE,
  CONTROLS_NEEDS_JAR_CODE,
  VEHICLES_NEEDS_JAR_CODE,
  ExportProblemCodes.notInEject,
  ExportProblemCodes.needsJar,
  PARTICLE_TEXTURE_MISSING_CODE,
  SIGN_GUI_PICTURE_MISSING_CODE,
  HUD_PICTURE_MISSING_CODE,
  // What blocks Play and Share my mod.
  ExportProblemCodes.noFabricTarget,
  ExportProblemCodes.runtimeMissing,
  ExportProblemCodes.geckolibMissing,
  ExportProblemCodes.noGeckolibTarget,
  // What Export as a Paper plugin can say (B786's codes, worded by B788).
  ExportProblemCodes.noPaperTarget,
  ExportProblemCodes.paperRuntimeMissing,
  ExportProblemCodes.paperFabricOnly,
  // Rules on Paper (ADR 0144 A5; B1102's codes, worded by B1104).
  ExportProblemCodes.paperRuleNeedsMod,
  ExportProblemCodes.paperRulesRun,
  ExportProblemCodes.paperRhinoMissing,
  ExportProblemCodes.paperResourcePackApart,
  ExportProblemCodes.paperPlainArgument,
];

const element = (id: string, kind: string, data: Element['data']): Element =>
  ({ id, kind, data, meta: {} }) as unknown as Element;

const project = (elements: Element[]): Project =>
  ({
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements, assets: [] }],
  }) as unknown as Project;

const problem = (code: string, extra: Partial<Problem> = {}): Problem => ({
  severity: 'error',
  code,
  message: `The original message of ${code}.`,
  ...extra,
});

describe('plain-language problems', () => {
  // The client batch's words come from a chunk of their own (B1016).
  beforeAll(async () => {
    await clientPlainProblemsLoaded;
  });

  it('has plain words for every code a beginner can meet (from the plugins’ code lists)', () => {
    expect(BEGINNER_CODES.length).toBeGreaterThan(100);
    const missing = BEGINNER_CODES.filter((code) => PLAIN_PROBLEMS[code] === undefined);
    expect(missing).toEqual([]);
  });

  it('has plain words for every code of games batch 3 (B881 to B891, worded by B893)', () => {
    const root = join(import.meta.dirname, '..', '..', 'packages', 'plugins', 'games', 'src');
    const files = [
      'validators-main-lobby.ts',
      // B785: a game's Paper settings.
      'validators-paper.ts',
      ...['flag', 'hill', 'series', 'kit-choice', 'mines', 'selling', 'ranks', 'own-islands'].map(
        (name) => `validators-mechanics/${name}.ts`,
      ),
    ];
    const codes = new Set<string>([
      'games.not-ready',
      'games.too-many-games',
      'games.checkpoints.no-winner',
    ]);
    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      for (const match of source.matchAll(/'(games\.[a-z-]+\.[a-z-]+)'/g))
        codes.add(match[1] as string);
    }
    expect(codes.size).toBeGreaterThan(60);
    expect([...codes].filter((code) => PLAIN_PROBLEMS[code] === undefined)).toEqual([]);
  });

  it('names the thing and shows no ids, pointers or code words', () => {
    for (const [code, entry] of Object.entries(PLAIN_PROBLEMS)) {
      const text = entry.words('Ruby Lamp');
      expect(text, code).not.toMatch(/[a-z0-9_]+:[a-z0-9_/]+/);
      expect(text, code).not.toMatch(/\/[a-z]+\/\d/);
      expect(text, code).not.toMatch(/\b(tick|ticks|json|element|texture|entity)\b/i);
      expect(text, code).toMatch(/[.!]$/);
    }
  });

  it('uses the display name of the thing and falls back for unknown codes', () => {
    const lamp = element('ruby:ruby_lamp', 'msm:block', { display_name: 'Ruby Lamp' });
    const egg = element('ruby:spark', 'msm:entity', {});
    const current = project([lamp, egg]);
    const missingModel = problem('blocks-items.missing-model', { elementId: lamp.id });
    expect(problemThingName(current, missingModel)).toBe('Ruby Lamp');
    expect(plainProblem(missingModel, 'Ruby Lamp')).toEqual({
      text: 'Ruby Lamp has no shape picture (model) to show. Pick a picture for it.',
      known: true,
    });
    expect(problemThingName(current, problem('x', { elementId: egg.id }))).toBe('Spark');
    expect(problemThingName(current, problem('x'))).toBe('your mod');
    expect(plainProblem(problem('scripting.something'), 'Spark')).toEqual({
      text: 'Something in Spark needs fixing.',
      known: false,
    });
  });

  it('shows the problem’s own sentence where it carries a rule or counts (B1104)', () => {
    for (const [code, message] of [
      [
        'rules.needs-jar',
        'Rules that need MSM’s Fabric mod: 2 of 5. Rules that play from the data pack: 3.',
      ],
      [
        'export.paper.rule-needs-mod',
        "When a player uses any mob: play an animation. Playing an animation needs MSM's Fabric mod. It is left out on your server.",
      ],
      [
        'export.paper.rules-run',
        '3 rules run on your server: 2 as data pack functions, 1 by the plugin.',
      ],
    ] as const) {
      expect(plainProblem({ severity: 'info', code, message }, 'Rules'), code).toEqual({
        text: message,
        known: true,
      });
      // The table's own line stays for a list that names only the code.
      expect(PLAIN_PROBLEMS[code]?.words('Rules')).toMatch(/\.$/);
    }
    expect(plainProblem(problem('export.paper.rhino-missing'), 'your mod').text).toBe(
      'MCSuperMods is missing the part it needs to make Paper server plugins. Reinstall MCSuperMods.',
    );
    expect(PLAIN_PROBLEMS['export.paper.rules-not-run']).toBeUndefined();
  });

  it('says what a version does not have yet for a release and for a test version (ADR 0149 D5)', () => {
    const release = { mcVersion: '2.0', channel: 'release' } as const;
    const test = { mcVersion: '2.1-snapshot-1', channel: 'snapshot' } as const;
    expect(notYetWords('paper', release, '1.0')).toBe(
      'Minecraft 2.0 does not have Paper server plugins yet: move your mod back to Minecraft 1.0 with File, Move to another Minecraft version… to make one.',
    );
    expect(notYetWords('java-project', release, '1.0')).toBe(
      'Minecraft 2.0 does not have Java projects yet: move your mod back to Minecraft 1.0 with File, Move to another Minecraft version… to export one.',
    );
    expect(notYetWords('paper', release, null)).toBe(
      'Minecraft 2.0 does not have Paper server plugins yet.',
    );
    // A test version keeps the test version's sentence, never "does not have ... yet".
    expect(notYetWords('paper', test, '1.0')).toBe(
      'This mod is made for a test version of Minecraft. PaperMC makes Paper only for released versions, so move your mod to a released version to make a Paper plugin.',
    );
    expect(notYetWords('java-project', test, '1.0')).toContain('test version of Minecraft');
    // The session's problems carry the sentence; Things to fix shows it as it is.
    const problems = withVersionWords(
      [
        problem(NOT_YET_CODES.paper),
        problem(NOT_YET_CODES['java-project']),
        problem('export.geckolib-missing'),
      ],
      release,
      { paper: '1.0', 'java-project': null },
    );
    expect(problems.map((entry) => plainProblem(entry, 'Ruby').text)).toEqual([
      notYetWords('paper', release, '1.0'),
      notYetWords('java-project', release, null),
      PLAIN_PROBLEMS['export.geckolib-missing']?.words('Ruby'),
    ]);
    for (const entry of problems)
      expect(plainProblem(entry, 'Ruby').text).not.toMatch(/mc-|export\./);
  });

  it('says what an older version is not given, naming the newer one that has it (ADR 0158 D9)', () => {
    const older = { mcVersion: '1.90.1', channel: 'release', support: 'older' } as const;
    expect(notYetWords('paper', older, '2.0')).toBe(
      'Minecraft 1.90.1 is an older version, and MCSuperMods makes Paper server plugins only for newer ones: move your mod to Minecraft 2.0 with File, Move to another Minecraft version… to make one.',
    );
    expect(notYetWords('java-project', older, '2.0')).toBe(
      'Minecraft 1.90.1 is an older version, and MCSuperMods makes Java projects only for newer ones: move your mod to Minecraft 2.0 with File, Move to another Minecraft version… to export one.',
    );
    expect(notYetWords('java-project', older, null)).toBe(
      'Minecraft 1.90.1 is an older version, and MCSuperMods makes Java projects only for newer ones.',
    );
  });

  it('gives the Rule cards words only for known codes', () => {
    const words = plainProblemWords(project([]));
    expect(words(problem('rules.too-many-steps', { elementId: 'ruby:rules' }))).toBe(
      'A rule in Rules has more than 50 steps. Split it in two.',
    );
    expect(words(problem('rules.something-new'))).toBeUndefined();
  });

  it('offers "Remove this step" on a broken rule step and removes exactly it', () => {
    const fixed = plainProblem(problem('rules.unknown-step'), 'Rules');
    expect(fixed.fix).toBe('remove-step');
    expect(PLAIN_FIX_LABELS['remove-step']).toBe('Remove this step');
    expect(stepPointerOf('/rules/1/do/2/else/0/amount')).toBe('/rules/1/do/2/else/0');
    expect(stepPointerOf('/rules/1/when')).toBeNull();
    expect(stepPointerOf(undefined)).toBeNull();
    const book = { format: 1, rules: [{ key: 'a', do: [{ step: 'x' }, { step: 'y' }] }] };
    expect(removeAtPointer(book, '/rules/0/do/0')).toEqual({
      format: 1,
      rules: [{ key: 'a', do: [{ step: 'y' }] }],
    });
    expect(book.rules[0]?.do).toHaveLength(2);
    expect(removeAtPointer(book, '/rules/0/do/5')).toBeNull();
    expect(removeAtPointer(book, '/rules/0/key')).toBeNull();
  });

  it('says in plain words that the Paper runtime is missing (B788)', () => {
    const missing = problem('export.paper.runtime-missing');
    expect(plainProblem(missing, 'your mod')).toEqual({
      text: 'MCSuperMods is missing the part it needs to make Paper server plugins. Reinstall MCSuperMods.',
      known: true,
    });
  });

  it('says the NeoForge jar’s problems in plain words (B1412)', async () => {
    // Merged by Export as a mod…'s module when it loads (B1412).
    await import('../src/renderer/src/session/export-mod');
    const codes = [
      ExportProblemCodes.neoforgeNoTarget,
      ExportProblemCodes.neoforgeRuntimeMissing,
      ExportProblemCodes.neoforgeBadModId,
      ExportProblemCodes.neoforgeLeftOut,
      ExportProblemCodes.neoforgeNote,
    ];
    expect(codes.filter((code) => PLAIN_PROBLEMS[code] === undefined)).toEqual([]);
    expect(plainProblem(problem(ExportProblemCodes.neoforgeRuntimeMissing), 'your mod').text).toBe(
      'MCSuperMods is missing the part it needs to make NeoForge mods. Reinstall MCSuperMods, or choose "Separate runtime and GeckoLib (for modpacks)" under More options.',
    );
  });

  it('offers "Paint the picture" for a missing mob picture at the right asset path', () => {
    const mob = element('ruby:spark', 'msm:entity', {
      components: { 'msm:animated_model': { texture: 'ruby:entity/spark' } },
    });
    const missing = problem('entities.missing-texture', {
      elementId: mob.id,
      path: '/components/msm:animated_model/texture',
    });
    expect(plainProblem(missing, 'Spark').fix).toBe('paint-picture');
    expect(missingPictureOf(project([mob]), missing)).toEqual({
      namespace: 'ruby',
      path: 'textures/entity/spark.png',
    });
    expect(
      missingPictureOf(project([mob]), { ...missing, path: '/components/msm:animated_model' }),
    ).toEqual({ namespace: 'ruby', path: 'textures/entity/spark.png' });
    expect(missingPictureOf(project([mob]), { ...missing, path: '/nothing' })).toBeNull();
  });
});

// An older version's conversion of the lowered files (ADR 0158 A5): its sentences name what was
// left out and the version, so they are shown as they are (B1377b).
describe.each(
  builtInTargets
    .filter((bundle) => bundle.target.convertLowered !== undefined)
    .map((bundle) => [bundle.target.id, bundle.target] as const),
)('plain words for the conversion of %s', (_id, target) => {
  it('shows the dropped and refused sentences as they are', () => {
    const converted = target.convertLowered?.([
      {
        path: 'data/ruby/dimension_type/sky.json',
        layer: 'datapack',
        contents: { has_ender_dragon_fight: true, min_y: 0, height: 256 },
      },
      {
        path: 'data/ruby/test_environment/odd.json',
        layer: 'datapack',
        contents: { type: 'minecraft:made_up_environment' },
      },
    ]);
    const problems = converted?.problems ?? [];
    expect(problems.map((one) => one.code).sort()).toEqual([
      'older-target.dropped',
      'older-target.refused',
    ]);
    for (const one of problems) {
      expect(plainProblem(one, 'Sky')).toEqual({ text: one.message, known: true });
    }
  });
});
