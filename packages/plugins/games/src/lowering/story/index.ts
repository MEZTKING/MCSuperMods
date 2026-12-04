/**
 * The lowering of `msm:story` (ADR 0132 D4; B742; the B740 spike's K30 and GL23): a story is its
 * own tab in the advancements screen, one advancement a step, so it plays without mods. Names in
 * `names.ts`, the data read by `model.ts`. A story `<ns>:<path>` lowers to:
 *
 * - **the tab's root** `<ns>:msm_games/story/<path>/root`: `minecraft:impossible`, granted by the
 *   story's `start` function (run as a player: by the story's own first-join advancement, by the
 *   tick line of a `game_start` story once the player has been put into a round of the
 *   namespace's game, or by a command, a Rules step or a button); its display is the tab's title,
 *   line, icon and background, with no toast and no chat line. Its reward `started` places the
 *   people the first time (a world flag) and gives the first steps that are `given`;
 * - **one advancement a step**, whose parent is the step it comes after (or the root) and which
 *   **checks its own order** (K30: a parent does not gate its child): `talks_to` is the data form
 *   `player_interacted_with_tagged` whose player condition is `player_has_advancement` of the
 *   step before; the other steps are `minecraft:impossible`, granted by a line that checks the
 *   step before in its selector: `enters_area` (the area's own tag on the player), `has_item`
 *   (`execute if items`) and `finishes_step` from the story's tick function, `defeats` from the
 *   reward of a hidden advancement on `player_killed_entity` (the data form, counted on an
 *   objective when more than one is needed), `given` from the step's `give` function (for
 *   functions and Rules). `hidden`, `show_toast` and `announce_to_chat` are the step's;
 * - **the step's reward**: experience and loot as the advancement's own rewards, everything else
 *   in the function `step/<id>/done` in the step's order (lines told in the chat by `tellraw`, a
 *   dialog, a kit's `give` function or an item by `give`, a teleport, a timer's start, a
 *   building by `place template`, a function);
 * - **the people**: each an interaction entity (`response:1b`, the person's tag) over a still
 *   villager or mob (`NoAI`, `Silent`, `Invulnerable`, `PersistenceRequired`, the name shown),
 *   placed in the Overworld by `place_people`; talking to one fires a hidden advancement on the
 *   same data form (once the story has started) whose reward shows the person's lines as a
 *   notice dialog and revokes it, so they can be talked to again;
 * - **Start again** (`restart`, a repeatable story): `advancement revoke @s from <root>`, the
 *   counts reset, and `start`.
 *
 * Every command line is filled from `TargetFacts.commands.forms` and every criterion from
 * `TargetFacts.dataForms` (plugin API 1.33.0); `minecraft:impossible` is the trigger only
 * commands grant. A reference the project lacks is lowered as written (the checks report it).
 */
import type {
  DataFormName,
  Element,
  Json,
  JsonObject,
  OutputFile,
  TargetFacts,
} from '@msm/plugin-api';
import { kitGiveFunction, timerFunction } from '../game/names';
import { snbtOf } from '../kit';
import {
  areaTag,
  fillForm,
  functionFile,
  GamesLoweringError,
  gamesFunctionId,
  isRecord,
  type SharedContribution,
  sharedFunctionFiles,
  textComponent,
} from '../shared-functions';
import { dataFile, worldFacts } from '../world-setup-files';
import {
  readStory,
  type StoryModel,
  type StoryPersonModel,
  type StoryStepModel,
  stepsById,
} from './model';
import { type StoryNames, storyNames } from './names';

export type {
  StoryDoesKind,
  StoryDoesModel,
  StoryModel,
  StoryPersonModel,
  StoryStartKind,
  StoryStepModel,
  StoryWhenKind,
  StoryWhenModel,
} from './model';
export { playOrder, readStory, STORY_DOES_KINDS, STORY_WHEN_KINDS, stepsById } from './model';
export { type StoryNames, storyNames } from './names';

/** The schema of an advancement file. */
const ADVANCEMENT_SCHEMA = 'resource:advancement';

/** The trigger only commands grant (every Java version since advancements came). */
const IMPOSSIBLE = Object.freeze({ trigger: 'minecraft:impossible' });

/**
 * The tab's background when the story names none: the stone of the game's own Minecraft tab (a
 * tab's root needs one; the schema of both targets requires it).
 */
export const STORY_DEFAULT_BACKGROUND = 'minecraft:gui/advancements/backgrounds/stone';

/** The score holder marking a story's people placed, on {@link StoryNames.peopleObjective}. */
export const STORY_PEOPLE_HOLDER = '#people';

/** The root's criterion, named in `start`. */
export const STORY_ROOT_CRITERION = 'start';

/** The slots `has_item` looks in: the hotbar and the inventory. */
export const STORY_ITEM_SLOTS = 'container.*';

/** The size of a person's interaction box (it stands over the look, so it takes the click). */
const PERSON_BOX = Object.freeze({ width: 1, height: 2 });

/** The icon a step shows in the tab, by what finishes it (`has_item` shows the item). */
export const STORY_STEP_ICONS: Readonly<Record<string, string>> = Object.freeze({
  enters_area: 'minecraft:compass',
  talks_to: 'minecraft:writable_book',
  defeats: 'minecraft:iron_sword',
  finishes_step: 'minecraft:map',
  given: 'minecraft:emerald',
});

/** Fills a data form; see `fillDataForm` of the game's lowering (the same rule). */
function fillData(target: TargetFacts, name: DataFormName, values: Record<string, Json>): Json {
  const form = target.dataForms?.[name];
  if (form === undefined) {
    throw new GamesLoweringError(
      `The target ${target.id} has no data form "${name}" (plugin API 1.33.0), so stories cannot be lowered for it.`,
    );
  }
  const fill = (value: Json): Json => {
    if (typeof value === 'string') {
      const key = /^<([a-z0-9_]+)>$/.exec(value)?.[1];
      if (key === undefined) return value;
      const filled = values[key];
      if (filled === undefined) {
        throw new GamesLoweringError(`The data form "${name}" needs a value for <${key}>.`);
      }
      return filled;
    }
    if (Array.isArray(value)) return value.map(fill);
    if (isRecord(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item)]));
    }
    return value;
  };
  return fill(form);
}

/** The advancement a step comes after: the step it names, or the root. */
function previousOf(step: StoryStepModel, names: StoryNames): string {
  return step.after === undefined ? names.root : names.step(step.after);
}

/** `@s[advancements={a=true,...}]`-style advancements argument. */
function advancementsArgument(wanted: Readonly<Record<string, boolean>>): string {
  return `advancements={${Object.entries(wanted)
    .map(([id, done]) => `${id}=${done}`)
    .join(',')}}`;
}

/** A selector with `filters` (written in order). */
const selector = (base: '@a' | '@s', ...filters: string[]): string =>
  filters.length === 0 ? base : `${base}[${filters.join(',')}]`;

/** The line that grants a step's criterion to `@s`. */
const grantLine = (target: TargetFacts, advancement: string, criterion: string): string =>
  fillForm(target, 'advancement_grant_only', { players: '@s', advancement, criterion });

/** An item argument with its `custom_data` checked, for `execute if items`. */
export function itemPredicateOf(item: string, customData: string | undefined): string {
  return customData === undefined ? item : `${item}[minecraft:custom_data~${customData}]`;
}

/** A position's centre on the block, for `summon`. */
const centre = (n: number): string => String(n + 0.5);

/** The inline notice dialog showing a person's lines. */
export function personDialog(person: StoryPersonModel): JsonObject {
  return {
    type: 'minecraft:notice',
    title: person.name,
    body: person.lines.map((line) => ({ type: 'minecraft:plain_message', contents: line })),
  };
}

/** The entity data of a person's interaction box. */
function interactionData(names: StoryNames, person: StoryPersonModel): string {
  return snbtOf({
    Tags: [names.peopleTag, names.personTag(person.id)],
    response: true,
  })
    .replace('response:true', 'response:1b')
    .replace(/\}$/, `,width:${PERSON_BOX.width}.0f,height:${PERSON_BOX.height}.0f}`);
}

/** The entity data of a person's look: still, silent, never hurt, never gone, named. */
function lookData(names: StoryNames, person: StoryPersonModel): string {
  const tags = snbtOf([names.peopleTag, names.personTag(person.id)]);
  const name = JSON.stringify(person.name);
  return `{Tags:${tags},NoAI:1b,Silent:1b,Invulnerable:1b,PersistenceRequired:1b,CustomName:${name},CustomNameVisible:1b}`;
}

/** The lines of `place_people`: the old ones removed, each person summoned. */
function placePeopleLines(model: StoryModel, names: StoryNames, target: TargetFacts): string[] {
  const lines = [fillForm(target, 'kill', { entities: `@e[tag=${names.peopleTag}]` })];
  for (const person of model.people) {
    const [x, y, z] = person.at;
    const summon = (entityType: string, data: string): string =>
      fillForm(target, 'in_run', {
        dimension: 'minecraft:overworld',
        command: fillForm(target, 'summon_with_data', {
          entity_type: entityType,
          x: centre(x),
          y,
          z: centre(z),
          entity_data: data,
        }),
      });
    if (person.look !== 'none') {
      const type =
        person.look === 'mob' ? (person.mob ?? 'minecraft:villager') : 'minecraft:villager';
      lines.push(summon(type, lookData(names, person)));
    }
    lines.push(summon('minecraft:interaction', interactionData(names, person)));
  }
  return lines;
}

/** The lines a finished step runs (experience and loot are the advancement's own rewards). */
function doneLines(step: StoryStepModel, target: TargetFacts): string[] {
  const lines: string[] = [];
  const fn = (id: string): string => fillForm(target, 'run_function', { function: id });
  for (const does of step.does) {
    switch (does.type) {
      case 'say':
        for (const line of does.lines) {
          lines.push(fillForm(target, 'tellraw', { players: '@s', text: textComponent(line) }));
        }
        break;
      case 'dialog':
        if (does.dialog !== '') {
          lines.push(fillForm(target, 'dialog_show', { players: '@s', dialog: does.dialog }));
        }
        break;
      case 'give':
        if (does.kit !== undefined) lines.push(fn(kitGiveFunction(does.kit)));
        else if (does.item !== undefined) {
          lines.push(
            fillForm(target, 'give', { players: '@s', item: does.item, count: does.count }),
          );
        }
        break;
      case 'teleport': {
        const [x, y, z] = does.at;
        lines.push(fillForm(target, 'teleport', { entities: '@s', x, y, z }));
        break;
      }
      case 'start_timer':
        if (does.timer !== '') lines.push(fn(timerFunction(does.timer, 'start')));
        break;
      case 'place_building': {
        if (does.structure === '') break;
        const [x, y, z] = does.at;
        lines.push(fillForm(target, 'place_template', { template: does.structure, x, y, z }));
        break;
      }
      case 'run_function':
        if (does.function !== '') lines.push(fn(does.function));
        break;
      default:
        break;
    }
  }
  return lines;
}

/** Whether a step has a `done` function: it does something besides experience and loot. */
export const runsDone = (step: StoryStepModel): boolean =>
  step.does.some((does) => does.type !== 'experience' && does.type !== 'loot');

/** The advancement's own rewards of a step: experience, loot and the `done` function. */
function stepRewards(step: StoryStepModel, names: StoryNames, hasDone: boolean): JsonObject {
  const experience = step.does.reduce(
    (sum, does) => (does.type === 'experience' ? sum + does.amount : sum),
    0,
  );
  const loot = step.does.flatMap((does) =>
    does.type === 'loot' && does.lootTable !== '' ? [does.lootTable] : [],
  );
  return {
    ...(experience > 0 ? { experience } : {}),
    ...(loot.length > 0 ? { loot } : {}),
    ...(hasDone ? { function: names.fn(`step/${step.id}/done`) } : {}),
  };
}

/** The entity data a person's interaction is found by, as `player_interacted_with_tagged` wants. */
const personNbt = (names: StoryNames, person: string): string =>
  `{Tags:[${JSON.stringify(names.personTag(person))}]}`;

/** The criterion of a step: the data form for `talks_to`, else granted by a command. */
function stepCriterion(step: StoryStepModel, names: StoryNames, target: TargetFacts): Json {
  if (step.when.type !== 'talks_to') return { ...IMPOSSIBLE };
  return fillData(target, 'player_interacted_with_tagged', {
    player_condition: fillData(target, 'player_has_advancement', {
      advancements: { [previousOf(step, names)]: true },
    }),
    entity_nbt: personNbt(names, step.when.person),
  });
}

/** A step's advancement. */
function stepAdvancement(
  step: StoryStepModel,
  names: StoryNames,
  target: TargetFacts,
  hasDone: boolean,
): JsonObject {
  const icon =
    step.when.type === 'has_item' && step.when.item !== ''
      ? step.when.item
      : (STORY_STEP_ICONS[step.when.type] ?? 'minecraft:emerald');
  const rewards = stepRewards(step, names, hasDone);
  return {
    parent: previousOf(step, names),
    display: {
      icon: { id: icon },
      title: step.title,
      description: step.description,
      frame: 'task',
      show_toast: step.toast,
      announce_to_chat: step.announce,
      hidden: step.hidden,
    },
    criteria: { [step.when.type]: stepCriterion(step, names, target) },
    ...(Object.keys(rewards).length > 0 ? { rewards } : {}),
  };
}

/** The line of the story's tick that grants a step when its selector finds the player. */
function tickLine(
  step: StoryStepModel,
  names: StoryNames,
  target: TargetFacts,
): string | undefined {
  const self = names.step(step.id);
  const before = previousOf(step, names);
  const grant = grantLine(target, self, step.when.type);
  switch (step.when.type) {
    case 'enters_area': {
      let tag: string;
      try {
        tag = areaTag(step.when.area);
      } catch {
        return undefined;
      }
      return fillForm(target, 'as_run', {
        entities: selector(
          '@a',
          `tag=${tag}`,
          advancementsArgument({ [before]: true, [self]: false }),
        ),
        command: grant,
      });
    }
    case 'has_item':
      if (step.when.item === '') return undefined;
      return fillForm(target, 'as_run', {
        entities: selector('@a', advancementsArgument({ [before]: true, [self]: false })),
        command: fillForm(target, 'if_items_run', {
          entities: '@s',
          item_slots: STORY_ITEM_SLOTS,
          item_predicate: itemPredicateOf(step.when.item, step.when.customData),
          command: grant,
        }),
      });
    case 'finishes_step': {
      const other = names.step(step.when.step);
      return fillForm(target, 'as_run', {
        entities: selector(
          '@a',
          advancementsArgument({ [before]: true, [other]: true, [self]: false }),
        ),
        command: grant,
      });
    }
    default:
      return undefined;
  }
}

/** Lowers one `msm:story` to its advancements and functions. */
export function lowerStory(element: Element, target: TargetFacts): OutputFile[] {
  const names = storyNames(element.id);
  const model = readStory(element.data);
  const folder = target.folders.data.advancement;
  const { namespace } = names;
  const advancement = (id: string, contents: Json): OutputFile =>
    dataFile(folder, id, contents, ADVANCEMENT_SCHEMA);
  const fileOf = (name: string, lines: readonly string[]): OutputFile =>
    functionFile(target, namespace, names.fnPath(name), lines);
  const run = (id: string): string => fillForm(target, 'run_function', { function: id });
  const files: OutputFile[] = [];
  const byId = stepsById(model);
  const steps = [...byId.values()].filter((step) => step.id !== '');
  const people = model.people.filter((person) => person.id !== '');

  // The tab's root and how the story starts.
  files.push(
    advancement(names.root, {
      display: {
        icon: { id: model.tab.icon },
        title: model.tab.title,
        description: model.tab.description,
        frame: 'task',
        background: model.tab.background ?? STORY_DEFAULT_BACKGROUND,
        show_toast: false,
        announce_to_chat: false,
        hidden: false,
      },
      criteria: { [STORY_ROOT_CRITERION]: { ...IMPOSSIBLE } },
      rewards: { function: names.fn('started') },
    }),
    fileOf('start', [grantLine(target, names.root, STORY_ROOT_CRITERION)]),
    fileOf('start_everyone', [
      fillForm(target, 'as_run', { entities: '@a', command: run(names.fn('start')) }),
    ]),
  );
  if (model.start === 'first_join') {
    files.push(
      advancement(names.firstJoin, {
        criteria: { joined: { trigger: worldFacts(target).firstJoinCriterion } },
        rewards: { function: names.fn('start') },
      }),
    );
  }

  // The root's reward: the people once, then the first steps that are given.
  const started: string[] = [];
  if (people.length > 0) {
    started.push(
      // A score marks the people placed (`#people` on the story's objective, made at load): the
      // first start places them, later starts leave them be.
      fillForm(target, 'score_add', {
        holders: STORY_PEOPLE_HOLDER,
        objective: names.peopleObjective,
        score: '0',
      }),
      fillForm(target, 'if_score_run', {
        holder: STORY_PEOPLE_HOLDER,
        objective: names.peopleObjective,
        range: '0',
        command: run(names.fn('place_people')),
      }),
      fillForm(target, 'score_set', {
        holders: STORY_PEOPLE_HOLDER,
        objective: names.peopleObjective,
        score: '1',
      }),
    );
    files.push(fileOf('place_people', placePeopleLines({ ...model, people }, names, target)));
  }
  for (const step of steps) {
    if (step.when.type === 'given' && step.after === undefined) {
      started.push(run(names.fn(`step/${step.id}/give`)));
    }
  }
  files.push(fileOf('started', started));

  // Each step: its advancement, its reward and how it is granted.
  const tick: string[] = [];
  const load: string[] = [];
  if (people.length > 0) {
    load.push(
      fillForm(target, 'objective_add', { objective: names.peopleObjective, criterion: 'dummy' }),
    );
  }
  if (model.start === 'game_start') {
    tick.push(
      fillForm(target, 'as_run', {
        entities: selector(
          '@a',
          `scores={${namespace}.msm_game=1..}`,
          advancementsArgument({ [names.root]: false }),
        ),
        command: run(names.fn('start')),
      }),
    );
  }
  for (const step of steps) {
    const self = names.step(step.id);
    const done = doneLines(step, target);
    const hasDone = runsDone(step);
    files.push(advancement(self, stepAdvancement(step, names, target, hasDone)));
    if (hasDone) files.push(fileOf(`step/${step.id}/done`, done));
    const line = tickLine(step, names, target);
    if (line !== undefined) tick.push(line);
    const guard = selector('@s', advancementsArgument({ [previousOf(step, names)]: true }));
    if (step.when.type === 'given') {
      files.push(
        fileOf(`step/${step.id}/give`, [
          fillForm(target, 'if_entity_run', {
            entities: guard,
            command: grantLine(target, self, 'given'),
          }),
        ]),
      );
    }
    if (step.when.type === 'defeats' && step.when.entityType !== '') {
      const trigger = names.kill(step.id);
      files.push(
        advancement(trigger, {
          criteria: {
            kill: fillData(target, 'player_killed_entity', {
              entity_condition: fillData(target, 'entity_is_type', {
                entity_type: step.when.entityType,
              }),
            }),
          },
          rewards: { function: names.fn(`step/${step.id}/killed`) },
        }),
      );
      const killed = [
        fillForm(target, 'advancement_revoke_only', { players: '@s', advancement: trigger }),
      ];
      if (step.when.count <= 1) {
        killed.push(
          fillForm(target, 'if_entity_run', {
            entities: guard,
            command: grantLine(target, self, 'defeats'),
          }),
        );
      } else {
        const objective = names.countObjective(step.id);
        load.push(fillForm(target, 'objective_add', { objective, criterion: 'dummy' }));
        killed.push(
          fillForm(target, 'if_entity_run', {
            entities: selector(
              '@s',
              advancementsArgument({ [previousOf(step, names)]: true, [self]: false }),
            ),
            command: fillForm(target, 'score_add', { holders: '@s', objective, score: 1 }),
          }),
          fillForm(target, 'if_score_run', {
            holder: '@s',
            objective,
            range: `${step.when.count}..`,
            command: grantLine(target, self, 'defeats'),
          }),
        );
      }
      files.push(fileOf(`step/${step.id}/killed`, killed));
    }
  }

  // The people: talking shows their lines, every time once the story has started.
  for (const person of people) {
    const trigger = names.person(person.id);
    files.push(
      advancement(trigger, {
        criteria: {
          talk: fillData(target, 'player_interacted_with_tagged', {
            player_condition: fillData(target, 'player_has_advancement', {
              advancements: { [names.root]: true },
            }),
            entity_nbt: personNbt(names, person.id),
          }),
        },
        rewards: { function: names.fn(`person/${person.id}/talk`) },
      }),
    );
    const talk = [
      fillForm(target, 'advancement_revoke_only', { players: '@s', advancement: trigger }),
    ];
    if (person.lines.length > 0) {
      talk.push(
        fillForm(target, 'dialog_show', { players: '@s', dialog: snbtOf(personDialog(person)) }),
      );
    }
    files.push(fileOf(`person/${person.id}/talk`, talk));
  }

  // Start again.
  if (model.repeatable) {
    const lines = [
      fillForm(target, 'advancement_revoke_from', { players: '@s', advancement: names.root }),
    ];
    for (const step of steps) {
      if (step.when.type === 'defeats' && step.when.count > 1) {
        lines.push(
          fillForm(target, 'score_reset', {
            holders: '@s',
            objective: names.countObjective(step.id),
          }),
        );
      }
    }
    lines.push(run(names.fn('start')));
    files.push(fileOf('restart', lines));
  }

  const contributions: SharedContribution[] = [];
  if (load.length > 0)
    contributions.push({ phase: 'load', path: names.fnPath('load'), lines: load });
  if (tick.length > 0)
    contributions.push({ phase: 'tick', path: names.fnPath('tick'), lines: tick });
  files.push(...sharedFunctionFiles(target, namespace, contributions));
  return files;
}

/**
 * The ids a story's lowering writes, for the app's registry view and the function checker
 * (`gamesGeneratedIds`): its functions and advancements, the plugin's load and tick tags it
 * joins, its people's entity tags and its count objectives.
 */
export function storyGeneratedIds(
  element: Element,
  add: (category: string, ...ids: string[]) => void,
): void {
  const names = storyNames(element.id);
  const model = readStory(element.data);
  const steps = [...stepsById(model).values()].filter((step) => step.id !== '');
  const people = model.people.filter((person) => person.id !== '');
  const fns = ['start', 'start_everyone', 'started'];
  const advancements = [names.root];
  if (model.start === 'first_join') advancements.push(names.firstJoin);
  if (people.length > 0) fns.push('place_people');
  if (model.repeatable) fns.push('restart');
  let tick = model.start === 'game_start';
  let load = false;
  for (const step of steps) {
    advancements.push(names.step(step.id));
    if (runsDone(step)) {
      fns.push(`step/${step.id}/done`);
    }
    if (['enters_area', 'has_item', 'finishes_step'].includes(step.when.type)) tick = true;
    if (step.when.type === 'given') fns.push(`step/${step.id}/give`);
    if (step.when.type === 'defeats' && step.when.entityType !== '') {
      advancements.push(names.kill(step.id));
      fns.push(`step/${step.id}/killed`);
      if (step.when.count > 1) {
        load = true;
        add('objective', names.countObjective(step.id));
      }
    }
  }
  for (const person of people) {
    advancements.push(names.person(person.id));
    fns.push(`person/${person.id}/talk`);
    add('tag', names.personTag(person.id));
  }
  if (people.length > 0) {
    add('tag', names.peopleTag);
    add('objective', names.peopleObjective);
    load = true;
  }
  if (tick) fns.push('tick');
  if (load) fns.push('load');
  add('function', ...fns.map((name) => names.fn(name)));
  add('advancement', ...advancements);
  for (const [phase, used] of [
    ['load', load],
    ['tick', tick],
  ] as const) {
    if (used) add('tag/function', gamesFunctionId(names.namespace, phase), `minecraft:${phase}`);
  }
}
