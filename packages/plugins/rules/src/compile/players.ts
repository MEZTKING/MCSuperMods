/**
 * Four player triggers on the function route (ADR 0144 A9; B1110): rules on a player joining,
 * dying, respawning and "every few seconds for each player" whose steps are all commands play
 * from the data pack alone, on a Paper server and in a vanilla data pack or a Map. A data pack
 * has no hook for them as the games kinds' functions have, so the overlay of one book, the host
 * (the first book, in the order compiled, with such a rule), carries a tick function that reads
 * scores the game itself moves, and the lines of the host's load function that make them. Pure.
 *
 * Names, all in the host book's namespace `<ns>` (the host's path is `<path>`):
 *
 * - `<ns>:msm_rules/tick/<path>`, in `#minecraft:tick`, with the parts `<that id>.joined`,
 *   `.died`, `.respawned` and `.every.<n>`, each run as one player at their place: it puts the
 *   player's mark back and then runs the hook's run functions, every book's, in book order and
 *   then rule order;
 * - a run function is `<book ns>:msm_rules/run/<book path>/player/<hook>/<rule key>`, the hook
 *   one of `joined`, `died`, `respawned` and `every`;
 * - **joining:** the objective `<ns>.msm_rules_left` counts the player's leavings (the
 *   criterion `minecraft.custom:minecraft.leave_game`, which moves at the leaving itself); a
 *   player with a leaving counted has come back, and a player without the entity tag
 *   `<ns>.msm_rules_seen` is here for the first time. The load function tags the players who
 *   are there when the pack loads, so a reload is no joining;
 * - **dying:** the objective `<ns>.msm_rules_died` (the criterion `deathCount`) above 0;
 * - **respawning:** dying marks the player on `<ns>.msm_rules_respawn`, and the mark is read
 *   once they are alive again (`@e[type=minecraft:player]` passes the dead over, `@a` does
 *   not);
 * - **every few seconds:** one counter a book on `<ns>.msm_rules`, the holder
 *   `#<book ns>.<book path>.every`, a tick at a time; the rules of one book on this trigger
 *   share the first rule's interval, at least 5 ticks, as its script's one handler does
 *   (ADR 0082 R16).
 *
 * The scores and the tag are the rules' own (`msm_rules_…`): the games kinds keep a round's
 * deaths, its respawn wait and a flag carrier's leaving on `<ns>.msm_died`, `<ns>.msm_respawn`
 * and `<ns>.msm_left`, and each reader puts its own score back, so a shared one would lose one
 * reader's events.
 *
 * All four act on the tick after the event (ADR 0144 RP14), at the start of that tick, before
 * the world moves: measured on a Paper server without the plugin and on vanilla servers of
 * both targets, each trigger once an event and not more (`docs/reference/spikes/b1110/`).
 * Differences from the script route, by design of the scores: every player's "every few
 * seconds" falls on the same tick (the script spreads the players); leaving the End by its
 * portal is no respawn (no death went before it); a death seen together with the leaving is
 * told at the player's next joining; a player who is alive again by the tick after their death
 * (the game rule for immediate respawn, a death without a death screen) is at the place they
 * came back to when the rule on dying runs, and the rule on respawning runs right after it.
 *
 * The criteria are the target's facts (`TargetFacts.scoreboard`): a target that does not list
 * them keeps the four triggers on the script.
 */
import type { CommandFormName, TargetFacts } from '@msm/plugin-api';
import { rulesObjective } from './function';
import { commandForm, fillForm, piecesText } from './games';

/** The hook of each trigger a data pack hears by itself, as its run functions name it. */
const PLAYER_HOOKS = {
  player_joined: 'joined',
  player_died: 'died',
  player_respawned: 'respawned',
  player_every: 'every',
} as const;

/** A hook of the overlay's tick function. */
export type PlayerHook = (typeof PLAYER_HOOKS)[keyof typeof PLAYER_HOOKS];

/** The hook of a trigger the overlay's tick function fires; undefined for every other trigger. */
export const playerHook = (triggerId: string): PlayerHook | undefined =>
  (PLAYER_HOOKS as Readonly<Record<string, PlayerHook | undefined>>)[triggerId];

/** The objective criterion that counts a player's deaths. */
const DEATH_CRITERION = 'deathCount';
/** The objective criterion that counts a player's leavings. */
const LEAVE_CRITERION = 'minecraft.custom:minecraft.leave_game';
/** The criterion of an objective only commands move. */
const PLAIN_CRITERION = 'dummy';

/** The fewest ticks between two runs of "every few seconds", as the script's handler has it. */
export const MIN_EVERY_TICKS = 5;

/** The forms the tick and load functions write. */
const PLAYER_HOOK_FORMS: readonly CommandFormName[] = [
  'objective_add',
  'tag_add',
  'score_set',
  'score_add',
  'if_score_run',
  'if_entity_run',
  'as_at_run',
  'run_function',
];

/**
 * Whether the target has what the four triggers need without the mod: the two criteria among
 * its scoreboard facts and the forms the tick function writes.
 */
export const hasPlayerHookFacts = (target: TargetFacts): boolean =>
  target.scoreboard?.criteria.includes(DEATH_CRITERION) === true &&
  target.scoreboard.criteria.includes(PLAIN_CRITERION) &&
  target.scoreboard.customStatCriteria?.includes(LEAVE_CRITERION) === true &&
  PLAYER_HOOK_FORMS.every((name) => commandForm(target, name) !== undefined);

const namespaceOf = (id: string): string => id.slice(0, id.indexOf(':'));
const pathOf = (id: string): string => id.slice(id.indexOf(':') + 1);

/** The run function of a rule on a player's hook. */
export const playerRunFunctionId = (bookId: string, hook: PlayerHook, key: string): string =>
  `${namespaceOf(bookId)}:msm_rules/run/${pathOf(bookId)}/player/${hook}/${key}`;

/** The host book's tick function. */
export const tickFunctionId = (bookId: string): string =>
  `${namespaceOf(bookId)}:msm_rules/tick/${pathOf(bookId)}`;

/** The ticks between two runs of a book's "every few seconds" rules, from its first rule. */
export const everyTicks = (intervalSeconds: number | undefined): number =>
  Math.max(MIN_EVERY_TICKS, Math.round((intervalSeconds ?? 1) * 20));

/** The run functions of the function-routed rules on the four triggers, across every book. */
export interface PlayerHookRules {
  /** In book order, then rule order. */
  readonly joined: readonly string[];
  readonly died: readonly string[];
  readonly respawned: readonly string[];
  /** One group a book, in book order: its interval and its run functions in rule order. */
  readonly every: readonly {
    readonly book: string;
    readonly ticks: number;
    readonly functions: readonly string[];
  }[];
}

/** What the host book's overlay carries for the four triggers. */
export interface PlayerHookFunctions {
  /** The tick function's id, for `#minecraft:tick`. */
  readonly tick: string;
  /** The tick function and its parts: id to lines. */
  readonly functions: Map<string, string[]>;
  /** The lines the host's load function starts with. */
  readonly load: string[];
  /** The objectives the functions name, for the function checker. */
  readonly objective: string[];
}

/** Whether any rule is function-routed on one of the four triggers. */
export const hasPlayerHookRules = (rules: PlayerHookRules): boolean =>
  rules.joined.length + rules.died.length + rules.respawned.length + rules.every.length > 0;

/**
 * The tick function, its parts and the load lines for `rules`, hosted by the book `host`;
 * undefined when there is no such rule or the target lacks a criterion or a form.
 */
export function writePlayerHooks(
  target: TargetFacts,
  host: string,
  rules: PlayerHookRules,
): PlayerHookFunctions | undefined {
  if (!hasPlayerHookRules(rules) || !hasPlayerHookFacts(target)) return undefined;
  const namespace = namespaceOf(host);
  const tick = tickFunctionId(host);
  const cmd = (
    name: CommandFormName,
    values: Readonly<Record<string, string | number>>,
  ): string => {
    const pieces = fillForm(
      commandForm(target, name) ?? '',
      Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, { text: String(value) }]),
      ),
    );
    return (pieces === undefined ? undefined : piecesText(pieces)) ?? '';
  };
  const call = (id: string): string => cmd('run_function', { function: id });
  /** A command run as each of `entities`, at their place. */
  const asEach = (entities: string, command: string): string =>
    cmd('as_at_run', { entities, anchor: '@s', command });
  const functions = new Map<string, string[]>();
  const lines: string[] = [
    '# Rules on a player joining, dying, respawning and every few seconds, read from scores.',
  ];
  const load: string[] = [];
  const objectives: string[] = [];
  const objective = (name: string, criterion: string): string => {
    objectives.push(name);
    load.push(cmd('objective_add', { objective: name, criterion }));
    return name;
  };
  /** A part of the tick function, run as one player: its mark put back, then the rules. */
  const part = (name: string, marks: readonly string[], runs: readonly string[]): string => {
    const id = `${tick}.${name}`;
    functions.set(id, [...marks, ...runs.map(call)]);
    return call(id);
  };

  if (rules.joined.length > 0) {
    const left = objective(`${namespace}.msm_rules_left`, LEAVE_CRITERION);
    const seen = `${namespace}.msm_rules_seen`;
    // The players there when the pack loads have not just joined.
    load.push(cmd('tag_add', { entities: '@a', tag: seen }));
    const joined = part(
      'joined',
      [
        cmd('tag_add', { entities: '@s', tag: seen }),
        cmd('score_set', { holders: '@s', objective: left, score: 0 }),
      ],
      rules.joined,
    );
    lines.push(asEach(`@a[tag=!${seen}]`, joined), asEach(`@a[scores={${left}=1..}]`, joined));
  }

  if (rules.died.length > 0 || rules.respawned.length > 0) {
    const died = objective(`${namespace}.msm_rules_died`, DEATH_CRITERION);
    const respawn =
      rules.respawned.length > 0
        ? objective(`${namespace}.msm_rules_respawn`, PLAIN_CRITERION)
        : undefined;
    lines.push(
      asEach(
        `@a[scores={${died}=1..}]`,
        part(
          'died',
          [
            cmd('score_set', { holders: '@s', objective: died, score: 0 }),
            ...(respawn === undefined
              ? []
              : [cmd('score_set', { holders: '@s', objective: respawn, score: 1 })]),
          ],
          rules.died,
        ),
      ),
    );
    if (respawn !== undefined) {
      const waiting = `scores={${respawn}=1..}`;
      // Looked for among every entity only while someone waits to respawn.
      lines.push(
        cmd('if_entity_run', {
          entities: `@a[${waiting},limit=1]`,
          command: asEach(
            `@e[type=minecraft:player,${waiting}]`,
            part(
              'respawned',
              [cmd('score_set', { holders: '@s', objective: respawn, score: 0 })],
              rules.respawned,
            ),
          ),
        }),
      );
    }
  }

  if (rules.every.length > 0) {
    const counters = rulesObjective(namespace);
    if (!objectives.includes(counters)) objective(counters, PLAIN_CRITERION);
    rules.every.forEach((group, index) => {
      const holder = `#${namespaceOf(group.book)}.${pathOf(group.book).replaceAll('/', '.')}.every`;
      const due = (command: string): string =>
        cmd('if_score_run', {
          holder,
          objective: counters,
          range: `${group.ticks}..`,
          command,
        });
      const [only] = group.functions;
      const each =
        group.functions.length === 1 && only !== undefined
          ? call(only)
          : part(`every.${index + 1}`, [], group.functions);
      lines.push(
        cmd('score_add', { holders: holder, objective: counters, score: 1 }),
        due(asEach('@a', each)),
        due(cmd('score_set', { holders: holder, objective: counters, score: 0 })),
      );
    });
  }

  functions.set(tick, lines);
  return { tick, functions, load, objective: objectives };
}
