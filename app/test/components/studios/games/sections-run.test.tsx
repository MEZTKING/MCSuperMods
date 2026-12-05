// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B747 (ADR 0132; plan `docs/PLAN-game-studio.md` B747): the game types TNT run, Parkour and
 * Murder mystery in the Game Studio and the hub. Their starters' games open with **A floor that
 * disappears**, **Checkpoints** and **Secret roles**, each with a live view that follows an edit
 * (the floors from the side with a runner's red trail; the course from above with numbered
 * checkpoints and each practice runner's last checkpoint and time; each role's title as only its
 * player sees it, beside what everyone sees); with every More options open each field of the
 * three mechanics has a place; the three are offered by **Add something** and the win "Someone
 * reaches the finish first" by **Players and rounds**; the catalogue cards read "Plays without
 * mods"; and each type's round script plays to a winner from the real lowered files of its
 * starter on both targets, in the Studio's live round too. The tick cost with seven practice
 * players is measured as sim commands a tick.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { type SchemaNode, validateJson } from '@msm/schemas';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogue } from '../../../../src/renderer/src/gamehub/catalogue-model';
import {
  cornerFor,
  focusOf,
  gameHolder,
  gameObjective,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  roundFactsOf,
} from '../../../../src/renderer/src/gamehub/rounds';
import { onFloor, topFloor } from '../../../../src/renderer/src/gamehub/rounds/tnt-run';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { runnersOn } from '../../../../src/renderer/src/studios/games/game-sections/CheckpointsSection';
import { MECHANIC_OFFERED } from '../../../../src/renderer/src/studios/games/game-sections/offered';
import {
  WIN_LABELS,
  winChoices,
} from '../../../../src/renderer/src/studios/games/game-sections/RoundSection';
import {
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  roundElements,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import {
  delayWords,
  redBehind,
} from '../../../../src/renderer/src/studios/games/game-sections/VanishingFloorSection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import { gameOf, loweredProject, playStarter, RUN_STARTERS, starterProject } from './run-rounds';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let gameSchema: SchemaNode;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  gameSchema = index.resolve('::msm::games::Game');
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/GameStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

const KINDS: ElementKind[] = [...(gamesPlugin.contributes.elementKinds ?? [])];
const kindOf = (id: string): ElementKind => {
  const kind = KINDS.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
};

function Harness(props: { stack: CommandStack; id: ResourceLocation }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

/** Opens the game of `project` in the Game Studio. */
function renderProject(project: Project) {
  const game = gameOf(project);
  const stack = new CommandStack(project);
  render(<Harness stack={stack} id={game.id} />);
  const data = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === game.id)?.data as {
      [key: string]: Json;
    };
  return { stack, data };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
const change = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
const mechanic = (data: { [key: string]: Json }, type: string) =>
  (data.mechanics as { [key: string]: Json }[]).find((one) => one.type === type) as {
    [key: string]: Json;
  };

const tnt = (values: Record<string, string> = {}) =>
  starterProject('tnt-run', bundle.target, values);
const parkour = (values: Record<string, string> = {}) =>
  starterProject('parkour', bundle.target, values);
const murder = () => starterProject('murder-mystery', bundle.target);

describe('the three types in the Game Studio', () => {
  it('TNT run: the floors from the side, the red trail and the floors follow an edit', async () => {
    const { data } = renderProject(tnt());
    await find('game-studio');
    const map = () => screen.getByTestId('game-vanishing-floor-map');
    const cells = (state: string) =>
      within(map())
        .getAllByTestId('game-vanishing-floor-cell')
        .filter((cell) => cell.dataset.state === state);
    // Three floors; 6 ticks at a sprint leave two red blocks behind the runner.
    expect(screen.getAllByTestId('game-vanishing-floor-floor')).toHaveLength(3);
    expect(redBehind(6)).toBe(2);
    expect(cells('red')).toHaveLength(2);
    expect(cells('gone').length).toBe(0);
    expect(within(map()).getByTestId('game-vanishing-floor-runner')).toBeTruthy();
    expect(screen.getByTestId('game-vanishing-floor-words').textContent).toBe(
      'Every block of tnt a player steps on turns red at once and is gone 6 ticks (0.3 seconds) later, so a player who stops falls through. 3 floors: a player who falls through one lands on the next.',
    );
    change('game-vanishing-floor-delay', '20');
    expect(mechanic(data(), 'vanishing_floor').delay_ticks).toBe(20);
    expect(cells('red')).toHaveLength(6);
    expect(screen.getByTestId('game-vanishing-floor-words').textContent).toContain(
      'gone 20 ticks (1 second) later',
    );
    fireEvent.click(screen.getByTestId('game-vanishing-floor-floor-2-remove'));
    expect(mechanic(data(), 'vanishing_floor').floors).toEqual([
      'demo:tnt_run/floor_1',
      'demo:tnt_run/floor_2',
    ]);
    expect(screen.getByTestId('game-vanishing-floor-words').textContent).toContain('2 floors');
    fireEvent.click(screen.getByTestId('game-vanishing-floor-falling'));
    expect(mechanic(data(), 'vanishing_floor').falling).toBe(true);
    expect(
      within(map()).getAllByTestId('game-vanishing-floor-falling-block').length,
    ).toBeGreaterThan(0);
    expect(delayWords(1)).toBe('1 tick (0.05 seconds)');
  });

  it('Parkour: numbered checkpoints, the finish, the fall box and each runner’s last one and time', async () => {
    const { data } = renderProject(parkour());
    await find('game-studio');
    const map = () => screen.getByTestId('game-checkpoints-map');
    expect(
      within(map())
        .getAllByTestId('game-checkpoints-box')
        .map((box) => box.textContent),
    ).toEqual(['1', '2', '3']);
    expect(within(map()).getByTestId('game-checkpoints-finish')).toBeTruthy();
    expect(within(map()).getByTestId('game-checkpoints-fall-box')).toBeTruthy();
    const rows = () =>
      screen
        .getAllByTestId('game-checkpoints-runner')
        .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent));
    const [alex, sam, kai] = rows();
    expect(alex?.slice(0, 2)).toEqual(['Alex', 'Finished']);
    expect(alex?.[2]).toMatch(/^0:\d\d\.\d\d$/);
    expect(sam?.slice(0, 2)).toEqual(['Sam', 'Checkpoint 2 of 3']);
    expect(kai).toEqual(['Kai', 'Checkpoint 1 of 3', '0:00.00']);
    expect(screen.getByTestId('game-checkpoints-words').textContent).toBe(
      '3 checkpoints in order and a finish. Runners go back to their last checkpoint by falling into the fall box, dying, using the carrot on a stick or typing /trigger. Each runner’s best time is kept.',
    );
    fireEvent.click(screen.getByTestId('game-checkpoints-add'));
    expect((mechanic(data(), 'checkpoints').checkpoints as Json[]).length).toBe(4);
    expect(within(map()).getAllByTestId('game-checkpoints-box')).toHaveLength(4);
    expect(rows()[1]?.[1]).toBe('Checkpoint 2 of 4');
    fireEvent.click(screen.getByTestId('game-checkpoints-back-item'));
    expect(mechanic(data(), 'checkpoints').back).toEqual(['fall', 'death', 'trigger']);
    fireEvent.click(screen.getByTestId('game-checkpoints-has-fall'));
    expect(mechanic(data(), 'checkpoints').fall).toBeUndefined();
    expect(within(map()).queryByTestId('game-checkpoints-fall-box')).toBeNull();
    expect(screen.getByTestId('game-checkpoints-words').textContent).toContain(
      'Add a fall box in More options.',
    );
    fireEvent.click(screen.getByTestId('game-checkpoints-keep-best'));
    expect(mechanic(data(), 'checkpoints').keep_best).toBe(false);
  });

  it('Parkour: the runners’ times are the course at a sprint, as the board shows them', () => {
    const runners = runnersOn([
      [0, 0],
      [11.2, 0],
      [11.2, 5.6],
    ]);
    expect(runners).toEqual([
      { name: 'Alex', last: 'finish', ticks: 60 },
      { name: 'Sam', last: 1, ticks: 0 },
      { name: 'Kai', last: 1, ticks: 0 },
    ]);
  });

  it('Murder mystery: each role’s title only its player sees, and the chat names no role', async () => {
    const { data } = renderProject(murder());
    await find('game-studio');
    const cards = () => screen.getAllByTestId('game-secret-roles-card');
    expect(cards().map((card) => card.dataset.role)).toEqual(['murderer', 'detective', 'innocent']);
    for (const card of cards()) {
      expect(card.textContent).toContain('only the player sees this');
    }
    expect(
      within(cards()[0] as HTMLElement).getByTestId('game-secret-roles-card-title').textContent,
    ).toBe('Murderer');
    const publicLines = screen.getByTestId('game-secret-roles-public').textContent ?? '';
    for (const role of ['Murderer', 'Detective', 'Innocent']) {
      expect(publicLines).not.toContain(role);
    }
    expect(screen.getByTestId('game-secret-roles-words').textContent).toBe(
      'One secret role: Murderer. Each player is told their own role, and no line in the chat names one. While a round is played, death and advancement messages are off; they are back on after. Nobody drops anything when they die.',
    );
    change('game-secret-roles-title-murderer', 'The Shadow');
    expect(
      (mechanic(data(), 'secret_roles').titles as { role: string; title: string }[])[0]?.title,
    ).toBe('The Shadow');
    expect(
      within(cards()[0] as HTMLElement).getByTestId('game-secret-roles-card-title').textContent,
    ).toBe('The Shadow');
    fireEvent.click(screen.getByTestId('game-secret-roles-secret-detective'));
    expect(mechanic(data(), 'secret_roles').roles).toEqual(['murderer', 'detective']);
    expect(screen.getByTestId('game-secret-roles-words').textContent).toContain(
      '2 secret roles: Murderer, Detective.',
    );
    fireEvent.click(screen.getByTestId('game-secret-roles-quiet'));
    expect(mechanic(data(), 'secret_roles').quiet).toBe(false);
    expect(screen.getByTestId('game-secret-roles-words').textContent).toContain(
      'a death message can give a role away',
    );
  });

  it.each([
    ['TNT run', () => tnt()],
    ['Parkour', () => parkour()],
    ['Murder mystery', murder],
  ])('%s is in plain words with More options closed', async (_name, make) => {
    window.msmMoreOptionsOpen = false;
    renderProject(make());
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });

  it('plays each type’s round in the Studio’s live view to a winner', async () => {
    for (const [make, winner] of [
      [() => tnt(), 'Alex won the round of TNT run!'],
      [() => parkour(), 'Alex won the round of Parkour!'],
      [murder, 'won the round of Murder mystery!'],
    ] as const) {
      renderProject(make());
      await find('game-studio');
      await waitFor(
        () => expect(screen.getByTestId('game-round-lines').textContent).toContain(winner),
        { timeout: LAZY_CHUNK_TIMEOUT_MS },
      );
      cleanup();
    }
  });
});

describe('the three mechanics and the finish are offered', () => {
  it('in Add something, each with a default the schema accepts', async () => {
    for (const type of ['vanishing_floor', 'checkpoints', 'secret_roles'] as const) {
      expect(MECHANIC_OFFERED[type], type).toBe(true);
    }
    const project = murder();
    const game = gameOf(project);
    (game.data as { mechanics: Json[] }).mechanics = [];
    const { data } = renderProject(project);
    await find('game-studio');
    for (const type of ['vanishing_floor', 'checkpoints', 'secret_roles']) {
      expect(screen.getByTestId(`game-add-${type}`), type).toBeTruthy();
      fireEvent.click(screen.getByTestId(`game-add-${type}`));
    }
    expect(await find('game-checkpoints')).toBeTruthy();
    expect(screen.queryByTestId('game-checkpoints-not-ready')).toBeNull();
    expect(screen.queryByTestId('game-secret-roles-not-ready')).toBeNull();
    expect(screen.queryByTestId('game-vanishing-floor-not-ready')).toBeNull();
    const errors = validateJson(data(), gameSchema)
      .filter((problem) => problem.severity === 'error')
      .map((problem) => `${problem.path} ${problem.code}`);
    // A new disappearing floor waits for an area to be picked; nothing else is wrong.
    expect(errors.filter((line) => !line.includes('floors'))).toEqual([]);
  });

  it('in Players and rounds: the finish and the most points have words, offered once listed', () => {
    expect(WIN_LABELS.first_to_finish).toBe('Someone reaches the finish first');
    expect(WIN_LABELS.most_points).toBe('The time runs out: the most points wins');
    expect(winChoices('last_standing')).toContain('first_to_finish');
    // B748 lists `most_points`; until then a game that has it keeps it in the list.
    expect(winChoices('most_points')).toContain('most_points');
  });
});

/** The schema's field paths under `node` (as the Game Studio's own test walks them). */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 12) return [prefix];
  if (node.kind === 'reference') {
    return node.path.includes('VanillaComponents')
      ? [prefix]
      : schemaFieldPaths(node.resolve(), prefix, depth + 1);
  }
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    const named = node.fields.filter((field) => field.key !== '*');
    if (named.length === 0) return [prefix];
    const out = named.flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
    for (const spread of node.spreads) {
      if (spread.kind !== 'dispatcher') continue;
      const base = prefix.endsWith('[]') ? prefix.slice(0, -2) : prefix;
      for (const key of spread.keys()) {
        const member = spread.dispatch(key);
        if (member !== undefined)
          out.push(...schemaFieldPaths(member, `${base}[${key}]`, depth + 1));
      }
    }
    return out;
  }
  if (node.kind === 'list' && node.primitiveArray === undefined) {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}

describe('every field of the three mechanics has a place', () => {
  it('with every More options open', async () => {
    window.msmMoreOptionsOpen = true;
    const project = murder();
    const game = gameOf(project);
    const data = game.data as { mechanics: { [key: string]: Json }[] };
    data.mechanics.push(
      {
        type: 'vanishing_floor',
        floors: ['demo:floor'],
        block: 'minecraft:tnt',
        delay_ticks: 6,
        falling: true,
      },
      {
        type: 'checkpoints',
        checkpoints: [{ from: [0, 64, 0], to: [2, 66, 2], spawn: [1, 64, 1] }],
        finish: { from: [0, 64, 20], to: [2, 66, 22] },
        fall: { from: [-10, 40, -10], to: [10, 60, 30] },
        back: ['fall', 'item'],
        back_item: 'minecraft:feather',
        keep_best: true,
      },
    );
    // The two wins of batch 2 (B748 lists `most_points`; its fields are placed already).
    const round = (game.data as { round: { win: Json[] } }).round;
    round.win.push(
      { type: 'first_to_finish' },
      { type: 'most_points', objective: 'demo:murder_mystery/points', by: 'teams' },
    );
    expect(
      validateJson(data, gameSchema)
        .filter((problem) => problem.severity === 'error')
        .map((problem) => `${problem.path} ${problem.code}`),
    ).toEqual([]);
    renderProject(project);
    const studio = await find('game-studio');
    const fields = new Set(
      [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
        (node.dataset.field ?? '').split(' ').filter((one) => one !== ''),
      ),
    );
    const reached = (path: string) =>
      [...fields].some(
        (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
      );
    const paths = schemaFieldPaths(gameSchema, '').filter((path) =>
      /^mechanics\[(vanishing_floor|checkpoints|secret_roles)\]|^round\.win\[(first_to_finish|most_points)\]/.test(
        path,
      ),
    );
    expect(paths).toEqual(
      expect.arrayContaining([
        'mechanics[vanishing_floor].delay_ticks',
        'mechanics[checkpoints].checkpoints[].spawn',
        'mechanics[checkpoints].fall.to',
        'mechanics[secret_roles].titles[].subtitle',
      ]),
    );
    expect(paths.filter((path) => !reached(path))).toEqual([]);
  });
});

describe('the catalogue', () => {
  it('lists the three types with their pills, Plays without mods, and an example to try', () => {
    const { types } = buildCatalogue({
      starters: libraryStarters,
      examples: libraryExamples,
      target: bundle.target,
      exampleFor: (starterId, examples) => examples.find((one) => one.id === starterId)?.id,
    });
    const cards = RUN_STARTERS.map((id) => types.find((card) => card.id === id));
    expect(
      cards.map((card) => [card?.title, card?.playersLabel, card?.mark, card?.exampleId]),
    ).toEqual([
      ['TNT run', '2-16 players', 'without-mods', 'tnt-run'],
      ['Parkour', '1-50 players', 'without-mods', 'parkour'],
      ['Murder mystery', '4-16 players', 'without-mods', 'murder-mystery'],
    ]);
    expect(cards.every((card) => card?.comingSoon === false)).toBe(true);
  });
});

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'the round scripts on %s, from the starters’ real lowered files',
  (_id, target) => {
    it('TNT run: the floor drops under the two who stand still; the runner wins', () => {
      const { run } = playStarter('tnt-run', target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('Sam fell out.');
      expect(run.lines).toContain('Kai fell out.');
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of TNT run!');
    });

    it('TNT run: two floors too', () => {
      const { run } = playStarter('tnt-run', target, { floors: 'two' });
      expect(run.winners).toEqual(['Alex']);
    });

    it('Parkour: a fall sends Sam back; Alex reaches each checkpoint and the finish first', () => {
      const { run } = playStarter('parkour', target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('To Sam: Above the hotbar: Back to your last checkpoint');
      const two = run.lines.indexOf('To Alex: Above the hotbar: Checkpoint 2 of 3');
      const three = run.lines.indexOf('To Alex: Above the hotbar: Checkpoint 3 of 3');
      const finished = run.lines.findIndex((line) =>
        /^Alex finished in 0:\d\d\.\d\d\.$/.test(line),
      );
      expect(two).toBeGreaterThan(-1);
      expect(three).toBeGreaterThan(two);
      expect(finished).toBeGreaterThan(three);
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of Parkour!');
    });

    it('Murder mystery: roles only in private lines; the detective’s shot wins it for the innocents and the detective', () => {
      const { run } = playStarter('murder-mystery', target);
      expect(run.won).toBe(true);
      // Who was dealt which role, as each was told in a line of their own (the tags go with the
      // practice players when the round is over).
      const players = ['Alex', 'Sam', 'Kai', 'Ann'];
      const withRole = (role: string) =>
        players.filter((name) => run.lines.includes(`To ${name}: You are ${role}.`));
      const [murderer] = withRole('Murderer');
      const [detective] = withRole('Detective');
      expect(withRole('Murderer')).toHaveLength(1);
      expect(withRole('Detective')).toHaveLength(1);
      expect(withRole('Innocent')).toHaveLength(2);
      // Every line naming a role is a private one ("To Kai: ...").
      for (const line of run.lines) {
        if (/Murderer|Detective|Innocent/.test(line)) expect(line).toMatch(/^To [A-Z][a-z]+: /);
      }
      expect(run.lines).toContain(`${murderer} was shot by ${detective}`);
      // The detective wins with the innocents (B753): everyone but the murderer.
      const side = players.filter((name) => name !== murderer);
      expect(run.winners).toEqual(side);
      expect(run.lines).toContain(`${side.join(', ')} won the round of Murder mystery!`);
    });

    it('plays in the Studio’s live round on the games files alone', async () => {
      for (const id of RUN_STARTERS) {
        const project = starterProject(id, target);
        const game = gameOf(project);
        const elements = roundElements(project, game);
        const play = playRound({
          files: await lowerRoundFiles(elements, target),
          elements,
          gameId: game.id,
          target,
        });
        expect(isRoundPlay(play) && play.won, id).toBe(true);
        expect(isRoundPlay(play) && play.winners.length > 0, id).toBe(true);
      }
    });
  },
);

/**
 * Seven practice players play a round of each type, standing still (on the top floor for TNT
 * run, where the floor drops under them), for up to 60 seconds after the countdown; the sim's
 * function engine counts the commands each tick runs while the round is played.
 */
function tickCost(id: string, values: Record<string, string> = {}) {
  const target = bundle.target;
  const project = starterProject(id, target, values);
  const lowered = loweredProject(project, target);
  const elements = project.namespaces[0]?.elements ?? [];
  const facts = roundFactsOf(elements);
  if (facts === undefined) throw new Error('no game');
  const names = ['Alex', 'Sam', 'Kai', 'Noor', 'Ravi', 'Mia', 'Leo'];
  const top = topFloor(facts);
  const script: RoundScript = {
    type: facts.type,
    starter: id,
    players: names,
    steps: () =>
      names.map((who, n) => ({
        at: 0,
        action: {
          do: 'join' as const,
          who,
          ...(facts.lobbySpawn === undefined
            ? {}
            : {
                at: {
                  pos: [
                    facts.lobbySpawn[0] + (n % 3),
                    facts.lobbySpawn[1],
                    facts.lobbySpawn[2],
                  ] as const,
                },
              }),
        },
      })),
  };
  const source = new LocalWorldSource({
    files: toSimFiles(lowered.files),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    games: gamesProjectOf(project),
  });
  const engine = source.functions as unknown as { used: number; usedTick: number };
  source.functions.state.corner = cornerFor(focusOf(script, facts));
  source.tick();
  const player = new RoundPlayer(source, script, facts);
  player.begin();
  const state = () =>
    source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts));
  const counts: number[] = [];
  let placed = false;
  for (let tick = 0; tick < 20 * 90 && counts.length < 20 * 60; tick += 1) {
    source.tick();
    player.afterTick();
    if (state() !== ROUND_STATES.playing) continue;
    if (!placed && top !== undefined) {
      // On the top floor, a few blocks apart (the started hook's spread, made the same each run).
      names.forEach((who, n) => {
        const [x, y, z] = onFloor(top, 0.2 + 0.1 * n, 0.5);
        source.chat(`/tp ${who} ${x} ${y} ${z}`);
      });
      placed = true;
    }
    counts.push(engine.usedTick === source.ticksRun ? engine.used : 0);
  }
  const sorted = [...counts].sort((a, b) => a - b);
  return {
    ticks: counts.length,
    mean: counts.reduce((sum, one) => sum + one, 0) / Math.max(1, counts.length),
    most: sorted.at(-1) ?? 0,
  };
}

describe('the tick cost with seven practice players', () => {
  it.each([
    ['tnt-run', {}],
    ['parkour', {}],
    ['murder-mystery', {}],
  ] as const)('%s runs at most a few hundred commands a tick', (id, values) => {
    const cost = tickCost(id, values);
    expect(cost.ticks, id).toBeGreaterThan(20);
    // Reported in the brief's report: the mean and the most commands in one tick of play.
    process.stderr.write(
      `B747 tick cost ${id}: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick over ${cost.ticks} ticks\n`,
    );
    expect(cost.most).toBeLessThan(400);
  });
});
