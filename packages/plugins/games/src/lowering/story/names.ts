/**
 * The names a story's lowering writes (ADR 0132 D4; B742), in one place so the lowering, the
 * checks, the generated ids, the app's Story Studio and Try it agree. A story `<ns>:<path>`
 * writes under `<ns>:msm_games/story/<path>/`:
 *
 * - the advancements `root` (the tab), `step/<id>` (one a step), `person/<id>` (talking to a
 *   person; no display, revoked again at once so it fires every time), `kill/<step>` (a
 *   `defeats` step's kills; no display, revoked again at once) and, for a story started at the
 *   first join, `first_join` (no display);
 * - the functions `start` (as a player: starts the story for them), `start_everyone`, `started`
 *   (the root's reward), `place_people`, `tick` and `load` (with the plugin's tick and load),
 *   `restart` (a repeatable story), `step/<id>/done` (a step's reward), `step/<id>/give` (a
 *   `given` step, for functions and Rules), `step/<id>/killed` and `person/<id>/talk`;
 * - the entity tags `<ns>.story.<path>` (every person's entities) and `<ns>.story.<path>.<id>`
 *   (one person's), the objectives `<ns>.story.<path>.<step>` (a `defeats` step's count) and the
 *   storage flag `story_<path>_people` in `<ns>:msm_games` (the people are placed once).
 */
import type { ResourceLocation } from '@msm/plugin-api';
import { dotted, GAMES_FUNCTION_ROOT, gamesFunctionId, splitId } from '../shared-functions';

/** The names of one story; see the module comment. */
export interface StoryNames {
  readonly namespace: string;
  readonly path: string;
  /** The tab's root advancement. */
  readonly root: ResourceLocation;
  /** The advancement of the first join, for a story started then. */
  readonly firstJoin: ResourceLocation;
  /** A step's advancement. */
  step(id: string): ResourceLocation;
  /** The advancement fired by talking to a person. */
  person(id: string): ResourceLocation;
  /** The advancement fired by a kill a `defeats` step counts. */
  kill(stepId: string): ResourceLocation;
  /** A generated function's id. */
  fn(name: string): ResourceLocation;
  /** A generated function's path below `<ns>:msm_games/`. */
  fnPath(name: string): string;
  /** The entity tag every person of the story carries. */
  readonly peopleTag: string;
  /** The entity tag one person's interaction and look carry. */
  personTag(id: string): string;
  /** The objective counting a `defeats` step's kills. */
  countObjective(stepId: string): string;
  /** The world storage holding the people-placed flag. */
  readonly storage: string;
  /** The flag's key in {@link StoryNames.storage}. */
  readonly peopleFlag: string;
}

/** The names of the story `id`. */
export function storyNames(id: string): StoryNames {
  const { namespace, path } = splitId(id);
  const base = `story/${path}`;
  const fnPath = (name: string): string => `${base}/${name}`;
  const fn = (name: string): ResourceLocation => gamesFunctionId(namespace, fnPath(name));
  const tag = `${namespace}.story.${dotted(path)}`;
  return {
    namespace,
    path,
    root: fn('root'),
    firstJoin: fn('first_join'),
    step: (step) => fn(`step/${step}`),
    person: (person) => fn(`person/${person}`),
    kill: (step) => fn(`kill/${step}`),
    fn,
    fnPath,
    peopleTag: tag,
    personTag: (person) => `${tag}.${person}`,
    countObjective: (step) => `${tag}.${step}`,
    storage: `${namespace}:${GAMES_FUNCTION_ROOT}`,
    peopleFlag: `story_${path.replaceAll(/[^a-z0-9_]/g, '_')}_people`,
  };
}
