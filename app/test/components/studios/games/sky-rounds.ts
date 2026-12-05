/**
 * Batch 2's Sky battles, Survival games and UHC (B746) as their starters make them, lowered by
 * the real built-in plugins (every element: the game, its kit, templates, loot tables and hooks,
 * as an export writes them) and played by the types' round scripts in `@msm/sim` with the
 * project's structure templates, as Try it plays them.
 */
import {
  type Element,
  ElementKindRegistry,
  lowerProject,
  type Project,
  type ResourceLocation,
  registerPlugin,
} from '@msm/core';
import type { ContentBundle, Target } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { LocalWorldSource } from '@msm/sim';
import {
  playRoundHeadless,
  type RoundRun,
  roundFactsOf,
  roundScriptFor,
} from '../../../../src/renderer/src/gamehub/rounds';
import { builtInPlugins } from '../../../../src/renderer/src/plugins/built-in';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { element } from '../../fixtures';

/** The three starters, by id. */
export const SKY_STARTERS = ['sky-battles', 'survival-games', 'uhc'] as const;

/** A starter's project in namespace `demo` on `target`. */
export function starterProject(
  id: string,
  target: Target,
  values: Record<string, string> = {},
): Project {
  const starter = libraryStarters.find((one) => one.id === id);
  if (starter?.build === undefined) throw new Error(`no starter ${id}`);
  const bundle = starter.build({
    namespace: 'demo',
    projectName: 'Demo',
    target,
    values,
  }) as ContentBundle;
  const elements: Element[] = bundle.elements.map((one) =>
    element(one.id as ResourceLocation, one.kind, one.data),
  );
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [target.id],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

let registry: ElementKindRegistry | undefined;

/** The project lowered by the built-in plugins, as Try it reads it. */
export function loweredProject(project: Project, target: Target) {
  if (registry === undefined) {
    registry = new ElementKindRegistry();
    for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
  }
  return lowerProject(project, registry, target, { plugins: [...builtInPlugins] });
}

/** The game element of a project. */
export const gameOf = (project: Project): Element => {
  const game = project.namespaces[0]?.elements.find((one) => one.kind === 'msm:game');
  if (game === undefined) throw new Error('no game');
  return game;
};

/** The game rules the three starters' rounds turn, as a new world has them. */
const NEW_WORLD_RULES: readonly (readonly [string, boolean])[] = [
  ['natural_health_regeneration', true],
  ['pvp', true],
];

/** A starter's round played on its real lowered files: the run and the source. */
export function playStarter(
  id: string,
  target: Target,
  values: Record<string, string> = {},
): { run: RoundRun; source: LocalWorldSource; commands: number[] } {
  const project = starterProject(id, target, values);
  const lowered = loweredProject(project, target);
  const elements = project.namespaces[0]?.elements ?? [];
  const facts = roundFactsOf(elements);
  if (facts === undefined) throw new Error('no game');
  const script = roundScriptFor(facts.type);
  if (script === undefined) throw new Error(`no script for ${facts.type}`);
  const source = new LocalWorldSource({
    files: toSimFiles(lowered.files),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    games: gamesProjectOf(project),
  });
  // B883: a round records each game rule it turns and puts back what it found; Try it reads a
  // rule only once it is set, so the world's rules start as a new world has them.
  for (const [rule, value] of NEW_WORLD_RULES) source.chat(`/gamerule ${rule} ${value}`);
  const commands: number[] = [];
  const run = playRoundHeadless(source, script, facts, { maxTicks: 20 * 120 });
  return { run, source, commands };
}
