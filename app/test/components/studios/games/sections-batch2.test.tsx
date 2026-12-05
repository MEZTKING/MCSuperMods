// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * What the Game Studio's three batch 2 test files (`sections-sky`, `sections-run` and
 * `sections-hidden`; ADR 0132, plan `docs/PLAN-game-studio.md` B746, B747, B748) share, as one
 * table with a row per batch (B757): each type's round plays to a winner in the Studio's live view;
 * the batch's mechanics are offered by **Add something**, each with a default the schema accepts;
 * with every More options open each field of those mechanics has a place; and the catalogue lists
 * the types with their pills, "Plays without mods" and an example to try. The types' own live
 * views, the round scripts on both targets and the tick cost stay in the three files.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { type SchemaNode, validateJson } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogue, MARK_LABELS } from '../../../../src/renderer/src/gamehub/catalogue-model';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { MECHANIC_OFFERED } from '../../../../src/renderer/src/studios/games/game-sections/offered';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { schemaState } from '../blocks-items/harness';
import { HIDDEN_STARTERS } from './hidden-rounds';
import { RUN_STARTERS } from './run-rounds';
import { gameOf, SKY_STARTERS, starterProject } from './sky-rounds';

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
const project = (id: string, values: Record<string, string> = {}) =>
  starterProject(id, bundle.target, values);
const mechanicsOf = (made: Project) =>
  (gameOf(made).data as { mechanics: { [key: string]: Json }[] }).mechanics;
const errorsOf = (data: Json) =>
  validateJson(data, gameSchema)
    .filter((problem) => problem.severity === 'error')
    .map((problem) => `${problem.path} ${problem.code}`);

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

/** One batch of game types and what its Studio sections share. */
interface Batch {
  name: string;
  /** Each type's project and the line its live round ends with. */
  rounds: [() => Project, string][];
  /** The batch's mechanics, offered by Add something. */
  offered: string[];
  /** The game whose mechanics are emptied before Add something is used. */
  addTo: () => Project;
  /** The mechanics added, in order, each checked to open ready. */
  added: string[];
  /**
   * The schema errors left after adding, or `undefined` when the batch's mechanics need a pick
   * before they are whole (checked for each section opening ready instead).
   */
  errorsAfterAdding?: (errors: string[]) => string[];
  /** A game holding every field of the batch's mechanics, valid against the schema. */
  everyField: () => Project;
  /** A section that shows last, waited for before the fields are read. */
  waitFor?: string;
  /** The schema paths of the batch's mechanics. */
  paths: RegExp;
  /** Some of those paths, so an empty filter cannot pass. */
  somePaths: string[];
  /** The starters' ids in catalogue order and their cards. */
  starters: readonly string[];
  cards: [string, string, string][];
}

const BATCHES: Batch[] = [
  {
    name: 'B746 (Sky battles, Survival games, UHC)',
    rounds: [
      [() => project('sky-battles', { size: 'small' }), 'Alex won the round of Sky battles!'],
      [() => project('survival-games'), 'Kai won the round of Survival games!'],
      [() => project('uhc'), 'Alex won the round of UHC!'],
    ],
    offered: ['start_spots', 'loot_refill', 'grace', 'healing'],
    addTo: () => project('uhc'),
    added: ['grace'],
    everyField: () => {
      const made = project('survival-games');
      const mechanics = mechanicsOf(made);
      const spots = mechanics.find((one) => one.type === 'start_spots') as {
        spots: { [key: string]: Json }[];
      };
      (spots.spots[0] as { [key: string]: Json }).island = 'demo:survival_games/arena';
      (spots.spots[0] as { [key: string]: Json }).island_at = [-23, 98, -23];
      const refill = mechanics.find((one) => one.type === 'loot_refill') as {
        [key: string]: Json;
      };
      refill.areas = [{ area: 'demo:field', loot_table: 'demo:survival_games/field_chest' }];
      mechanics.push({ type: 'healing', natural: false, under_names: true, in_list: true });
      return made;
    },
    paths:
      /^mechanics\[(start_spots|loot_refill|grace|healing)\]|^mechanics\[border\]\.(damage|warning)/,
    somePaths: [
      'mechanics[start_spots].spots[].island_at',
      'mechanics[loot_refill].areas[].loot_table',
      'mechanics[healing].in_list',
      'mechanics[border].damage.buffer',
      'mechanics[border].warning.seconds',
    ],
    starters: SKY_STARTERS,
    cards: [
      ['Sky battles', '2-12 players', 'sky-battles'],
      ['Survival games', '4-24 players', 'survival-games'],
      ['UHC', '2-50 players', 'uhc'],
    ],
  },
  {
    name: 'B747 (TNT run, Parkour, Murder mystery)',
    rounds: [
      [() => project('tnt-run'), 'Alex won the round of TNT run!'],
      [() => project('parkour'), 'Alex won the round of Parkour!'],
      [() => project('murder-mystery'), 'won the round of Murder mystery!'],
    ],
    offered: ['vanishing_floor', 'checkpoints', 'secret_roles'],
    addTo: () => project('murder-mystery'),
    added: ['vanishing_floor', 'checkpoints', 'secret_roles'],
    // A new disappearing floor waits for an area to be picked; nothing else is wrong.
    errorsAfterAdding: (errors) => errors.filter((line) => !line.includes('floors')),
    everyField: () => {
      const made = project('murder-mystery');
      mechanicsOf(made).push(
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
      const round = (gameOf(made).data as { round: { win: Json[] } }).round;
      round.win.push(
        { type: 'first_to_finish' },
        { type: 'most_points', objective: 'demo:murder_mystery/points', by: 'teams' },
      );
      return made;
    },
    paths:
      /^mechanics\[(vanishing_floor|checkpoints|secret_roles)\]|^round\.win\[(first_to_finish|most_points)\]/,
    somePaths: [
      'mechanics[vanishing_floor].delay_ticks',
      'mechanics[checkpoints].checkpoints[].spawn',
      'mechanics[checkpoints].fall.to',
      'mechanics[secret_roles].titles[].subtitle',
    ],
    starters: RUN_STARTERS,
    cards: [
      ['TNT run', '2-16 players', 'tnt-run'],
      ['Parkour', '1-50 players', 'parkour'],
      ['Murder mystery', '4-16 players', 'murder-mystery'],
    ],
  },
  {
    name: 'B748 (Hide and seek, Build battle)',
    rounds: [
      [() => project('hide-and-seek'), 'Alex, Sam, Kai won the round of Hide and seek!'],
      [() => project('build-battle'), 'Alex won the round of Build battle!'],
    ],
    offered: ['disguise', 'plots', 'themes', 'voting'],
    addTo: () => project('build-battle'),
    added: ['plots', 'themes', 'voting', 'disguise'],
    errorsAfterAdding: (errors) => errors,
    everyField: () => {
      const made = project('hide-and-seek');
      const mechanics = mechanicsOf(made);
      const disguise = mechanics.find((one) => one.type === 'disguise') as {
        [key: string]: Json;
      };
      disguise.mob = 'minecraft:pig';
      mechanics.push(
        ...mechanicsOf(project('build-battle')).filter((one) =>
          ['plots', 'themes', 'voting'].includes(String(one.type)),
        ),
      );
      return made;
    },
    waitFor: 'game-voting',
    paths: /^mechanics\[(disguise|plots|themes|voting)\]/,
    somePaths: [
      'mechanics[disguise].block_state',
      'mechanics[disguise].found_by',
      'mechanics[plots].reset_between_rounds',
      'mechanics[themes].themes[].weight',
      'mechanics[voting].skip_own',
    ],
    starters: HIDDEN_STARTERS,
    cards: [
      ['Hide and seek', '3-20 players', 'hide-and-seek'],
      ['Build battle', '2-16 players', 'build-battle'],
    ],
  },
];

/** The section test id of a mechanic: `game-` and its type in kebab case. */
const sectionOf = (type: string) => `game-${type.replace(/_/g, '-')}`;

describe.each(BATCHES.map((batch) => [batch.name, batch] as const))(
  'the game types of %s',
  (_name, batch) => {
    it('play each type’s round in the Studio’s live view to a winner', async () => {
      for (const [make, winner] of batch.rounds) {
        renderProject(make());
        await find('game-studio');
        await waitFor(
          () => expect(screen.getByTestId('game-round-lines').textContent).toContain(winner),
          { timeout: LAZY_CHUNK_TIMEOUT_MS },
        );
        cleanup();
      }
    });

    it('have their mechanics offered in Add something, each with a default the schema accepts', async () => {
      for (const type of batch.offered) {
        expect(MECHANIC_OFFERED[type as keyof typeof MECHANIC_OFFERED], type).toBe(true);
      }
      const made = batch.addTo();
      (gameOf(made).data as { mechanics: Json[] }).mechanics = [];
      const { data } = renderProject(made);
      await find('game-studio');
      for (const type of batch.offered) {
        expect(screen.getByTestId(`game-add-${type}`), type).toBeTruthy();
      }
      for (const type of batch.added) {
        fireEvent.click(screen.getByTestId(`game-add-${type}`));
        expect(await find(sectionOf(type))).toBeTruthy();
        expect(screen.queryByTestId(`${sectionOf(type)}-not-ready`)).toBeNull();
      }
      if (batch.errorsAfterAdding !== undefined) {
        expect(batch.errorsAfterAdding(errorsOf(data()))).toEqual([]);
      }
    });

    it('give every field of their mechanics a place with every More options open', async () => {
      window.msmMoreOptionsOpen = true;
      const made = batch.everyField();
      expect(errorsOf(gameOf(made).data)).toEqual([]);
      renderProject(made);
      const studio = await find('game-studio');
      if (batch.waitFor !== undefined) await find(batch.waitFor);
      const fields = new Set(
        [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
          (node.dataset.field ?? '').split(' ').filter((one) => one !== ''),
        ),
      );
      const reached = (path: string) =>
        [...fields].some(
          (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
        );
      const paths = schemaFieldPaths(gameSchema, '').filter((path) => batch.paths.test(path));
      expect(paths).toEqual(expect.arrayContaining(batch.somePaths));
      expect(paths.filter((path) => !reached(path))).toEqual([]);
    });

    it('are in the catalogue with their pills, Plays without mods, and an example to try', () => {
      const { types } = buildCatalogue({
        starters: libraryStarters,
        examples: libraryExamples,
        target: bundle.target,
        exampleFor: (starterId, examples) => examples.find((one) => one.id === starterId)?.id,
      });
      const cards = batch.starters.map((id) => types.find((card) => card.id === id));
      expect(
        cards.map((card) => [card?.title, card?.playersLabel, card?.mark, card?.exampleId]),
      ).toEqual(
        batch.cards.map(([title, players, example]) => [title, players, 'without-mods', example]),
      );
      expect(cards.every((card) => card?.comingSoon === false)).toBe(true);
      // No card reads "Needs MSM's mod" (K31): the pill is the data pack's.
      const pills = cards.map((card) => (card?.mark == null ? '' : MARK_LABELS[card.mark]));
      expect(pills).toEqual(cards.map(() => 'Plays without mods'));
      expect(pills.join(' ')).not.toContain('Needs MSM’s mod');
    });
  },
);
