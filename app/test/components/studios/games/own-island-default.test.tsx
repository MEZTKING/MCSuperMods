// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B903 item 7: **An island each**'s default island is a real template, not `minecraft:island`:
 * the Skyblock starter's island (and the loot table its chest names), written into the mod when
 * the option is first turned on, with the mechanic, in one undo step.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ContentBundle, ElementKind, TargetFacts } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChangeItem } from '../../../../src/renderer/src/changeset/changeset';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../src/renderer/src/studios/blocks-items/host';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  mechanicContext,
  mechanicDefault,
  ownIslandChanges,
} from '../../../../src/renderer/src/studios/games/game-sections/game-model';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { applyItems } from '../../gamehub/add-game-support';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { schemaState } from '../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
const target = bundle.target as unknown as TargetFacts;
let schema: SchemaContextState;
let skyblock: ContentBundle;
beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  const starter = libraryStarters.find((one) => one.id === 'skyblock');
  if (starter === undefined) throw new Error('no Skyblock starter');
  skyblock = (await starter.build({
    namespace: 'demo',
    projectName: 'Demo',
    target: target as never,
    values: Object.fromEntries(
      (starter.parameters ?? []).map((one) => [one.id, one.default as Json]),
    ),
  })) as ContentBundle;
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/GameStudio'));
}, PRELOAD_TIMEOUT_MS);
afterEach(cleanup);

const GAME_ID = 'demo:island_race' as ResourceLocation;
const GAME = element(GAME_ID, 'msm:game', {
  type: 'custom',
  name: 'Island race',
  players: { min: 1, max: 8 },
  round: { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' },
  mechanics: [],
});
const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

describe('the default island (model)', () => {
  it('names the game’s own island, never minecraft:island', () => {
    const mechanic = mechanicDefault(
      'own_islands',
      mechanicContext(projectOf(GAME), GAME.data, GAME_ID),
    );
    expect(mechanic.island).toBe('demo:island_race/island');
    // Without the game's id: the mod's own namespace, still no vanilla id.
    expect(mechanicDefault('own_islands', mechanicContext(projectOf(GAME), GAME.data)).island).toBe(
      'demo:island',
    );
  });

  it("writes the Skyblock starter's island and its chest's loot table, once", () => {
    const { things, spawn } = ownIslandChanges(projectOf(GAME), GAME_ID, skyblock);
    expect(things.map((one) => [one.id, one.kind])).toEqual([
      ['demo:island_race/island', 'minecraft:structure_template'],
      ['demo:island_race/island_chest', 'minecraft:loot_table'],
    ]);
    const island = skyblock.elements.find((one) => one.id.endsWith('/island'));
    const data = things[0]?.data as { blocks: Json; block_entities: { nbt: string }[] };
    if (island === undefined) throw new Error('no island in the Skyblock starter');
    expect(data.blocks).toEqual((island.data as { blocks: Json }).blocks);
    expect(data.block_entities[0]?.nbt).toContain('LootTable:"demo:island_race/island_chest"');
    expect(spawn).toEqual([5, 3, 3]);
    // Turned on again later: the mod has its island already.
    const made = projectOf(
      GAME,
      ...things.map((one) => element(one.id as ResourceLocation, one.kind, one.data)),
    );
    expect(ownIslandChanges(made, GAME_ID, skyblock).things).toEqual([]);
  });
});

describe('An island each in Add something', () => {
  function Harness(props: { stack: CommandStack }) {
    const [, rerender] = useReducer((count: number) => count + 1, 0);
    useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
    const subject = props.stack.state.namespaces[0]?.elements.find((one) => one.id === GAME_ID);
    if (subject === undefined) return null;
    const kind = (gamesPlugin.contributes.elementKinds ?? []).find(
      (one) => one.id === 'msm:game',
    ) as ElementKind;
    return (
      <ElementForm
        project={props.stack.state}
        element={subject}
        kind={kind}
        problems={[]}
        schema={schema}
        onChange={(pointer, value, options) =>
          props.stack.execute(commands.setElementValue(GAME_ID, pointer, value, options ?? {}))
        }
        focusPointer={null}
        onFocused={vi.fn()}
      />
    );
  }

  it('adds the mechanic, the island and its loot table as one change', async () => {
    let project = projectOf(GAME);
    const applied: { items: readonly ChangeItem[]; label: string }[] = [];
    const host = {
      thumbnail: vi.fn(),
      revision: 0,
      paintTexture: vi.fn(),
      applyChanges: async (items: readonly ChangeItem[], label: string) => {
        applied.push({ items, label });
        project = applyItems(project, items);
      },
    } as unknown as BlocksItemsStudioHost;
    render(
      <BlocksItemsStudioHostContext.Provider value={host}>
        <Harness stack={new CommandStack(project)} />
      </BlocksItemsStudioHostContext.Provider>,
    );
    const add = await screen.findByTestId(
      'game-add-own_islands',
      {},
      { timeout: LAZY_CHUNK_TIMEOUT_MS },
    );
    fireEvent.click(add);
    await waitFor(() => expect(applied).toHaveLength(1));
    const [change] = applied;
    expect(change?.label).toBe('Add An island each');
    expect(change?.items.map((item) => [item.op, item.elementId])).toEqual([
      ['create', 'demo:island_race/island'],
      ['create', 'demo:island_race/island_chest'],
      ['update', GAME_ID],
    ]);
    const game = project.namespaces[0]?.elements.find((one) => one.id === GAME_ID);
    if (game === undefined) throw new Error('no game');
    const mechanics = (game.data as { mechanics: { type: string; island: string }[] }).mechanics;
    expect(mechanics).toHaveLength(1);
    expect(mechanics[0]).toMatchObject({
      type: 'own_islands',
      island: 'demo:island_race/island',
      spawn: [5, 3, 3],
    });
  });
});
