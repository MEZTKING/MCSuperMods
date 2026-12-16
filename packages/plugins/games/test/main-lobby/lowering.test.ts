/**
 * The main lobby's lowering (B886): its files for each way to choose, every line through the
 * offline checker on both targets, its generated ids, and a mod with one game and no main lobby
 * lowered byte for byte as before.
 */
import type { Element, Json, OutputFile } from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  gameKind,
  gamesGeneratedIds,
  gamesKinds,
  mainLobbyKind,
  mainLobbyPatches,
} from '../../src/index';
import { floorAreaPatches } from '../../src/lowering/game/mechanics/floor';
import { projectIdsOf, textOf, toolsFor } from '../pieces-support';
import { targetsWith } from '../targets-with';
import { applyPatches, expanded, fixtureElements, gameOf, NS, nightOf } from './support';

const THREE = ['spleef', 'tnt-run', 'sky-battles'] as const;

/** Every way and option of a main lobby, each lowered and checked. */
const VARIANTS: readonly [string, Record<string, Json>][] = [
  ['walk', {}],
  [
    'walk with a board, an area, a building and a welcome',
    {
      board: { title: 'Tonight' },
      area: `${NS}:pads/1`,
      building: { structure: `${NS}:spleef/arena`, at: [-8, 108, 6] },
      welcome: 'Welcome to game night!',
    },
  ],
  ['menu', { choose: 'menu', board: { title: 'Tonight' } }],
  ['menu with its own item', { choose: 'menu', menu_item: { name: 'Games', slot: 4 } }],
  ['vote', { choose: 'vote', vote_seconds: 20, board: { title: 'Votes' } }],
  ['in order', { choose: 'in_order', board: { title: 'Next up' } }],
  ['walk, then the next in order', { after_round: 'next_in_order' }],
];

const lowerAll = async (
  elements: readonly Element[],
  target: (typeof builtInTargets)[number]['target'],
) => {
  const files: OutputFile[] = [];
  for (const one of elements) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    files.push(...(await kind.lower(one, target)));
  }
  return files;
};

describe('the main lobby lowered (B886)', () => {
  it.each(VARIANTS)(
    '%s: every line passes the offline checker on both targets',
    async (_name, extra) => {
      const { elements } = nightOf(THREE, extra);
      const lobby = elements.find((one) => one.kind === 'msm:main_lobby') as Element;
      for (const bundle of targetsWith((target) => target.dataForms)) {
        const files = await lowerAll(elements, bundle.target);
        const own = await mainLobbyKind.lower(lobby, bundle.target);
        expect(own.length).toBeGreaterThan(10);
        const tools = await toolsFor(bundle);
        const folders = bundle.target.folders.data;
        const extraIds: Record<string, string[]> = {};
        for (const one of elements) {
          for (const [category, ids] of Object.entries(gamesGeneratedIds(one))) {
            extraIds[category] = [...(extraIds[category] ?? []), ...ids];
          }
        }
        // The building's structure is a project element the games kinds do not lower.
        extraIds.structure = [`${NS}:spleef/arena`];
        const projectIds = projectIdsOf(files, folders, extraIds);
        const found: string[] = [];
        let lines = 0;
        for (const file of own) {
          if (file.language !== 'mcfunction') continue;
          const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
          const [, namespace, path] = match as unknown as [string, string, string];
          const text = textOf(file);
          lines += text.split('\n').filter((line) => line.trim() !== '').length;
          const problems = await tools.mcfunction.check(text, {
            uri: defaultFunctionUri(namespace, path, folders.function),
            projectIds,
          });
          for (const problem of problems) {
            if (problem.severity !== 'error' && problem.severity !== 'warning') continue;
            found.push(
              `${bundle.target.id} ${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`,
            );
          }
        }
        expect(found).toEqual([]);
        expect(lines).toBeGreaterThan(30);
      }
    },
    120_000,
  );

  it('joins each listed game’s lobby hook, and names its files as gamesGeneratedIds says', async () => {
    const { elements, games } = nightOf(THREE);
    const lobby = elements.find((one) => one.kind === 'msm:main_lobby') as Element;
    const [bundle] = builtInTargets;
    if (bundle === undefined) throw new Error('no target');
    const files = await mainLobbyKind.lower(lobby, bundle.target);
    const paths = files.map((file) => file.path);
    games.forEach((game, i) => {
      const path = game.id.slice(game.id.indexOf(':') + 1);
      const hook = files.find(
        (file) => file.path === `data/${NS}/tags/function/msm_games/game/${path}/lobby.json`,
      );
      expect(hook?.merge).toBe('tag');
      expect(hook?.contents).toEqual({
        values: [`${NS}:msm_games/main_lobby/lobby/game/${i + 1}/back`],
      });
      const choose = files.find((file) =>
        file.path.endsWith(`/main_lobby/lobby/game/${i + 1}/choose.mcfunction`),
      );
      expect(textOf(choose as OutputFile)).toContain(
        `function ${NS}:msm_games/game/${path}/choose\nfunction ${NS}:msm_games/game/${path}/start\n`,
      );
    });
    const ids = gamesGeneratedIds(lobby);
    for (const path of paths.filter((one) => one.endsWith('.mcfunction'))) {
      const id = path.replace(/^data\/([^/]+)\/function\/(.+)\.mcfunction$/, '$1:$2');
      expect(ids.function, id).toContain(id);
    }
    expect(ids.objective).toContain(`${NS}.msm_game`);
  });

  it('lowers a mod with one game and no main lobby byte for byte as before (B883)', async () => {
    for (const folder of ['spleef', 'bed-wars', 'murder-mystery']) {
      const elements = fixtureElements(folder);
      expect(mainLobbyPatches(elements)).toEqual([]);
      const after = expanded(elements);
      // The main lobby's expander changes nothing: the copies are the floor's alone.
      expect(after).toEqual(applyPatches(elements, floorAreaPatches(elements)));
      const game = gameOf(after);
      const before = gameOf(applyPatches(elements, floorAreaPatches(elements)));
      for (const bundle of targetsWith((target) => target.dataForms)) {
        const a = await gameKind.lower(game, bundle.target);
        const b = await gameKind.lower(before, bundle.target);
        expect(JSON.stringify(a), folder).toBe(JSON.stringify(b));
        expect(a.some((file) => file.path.endsWith('/choose.mcfunction'))).toBe(false);
      }
    }
  });
});
