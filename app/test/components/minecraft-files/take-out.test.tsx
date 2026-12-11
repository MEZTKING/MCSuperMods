// @vitest-environment happy-dom
/**
 * **Take it out of the game** (ADR 0150 D3, B1228 over the spike B1223's S6): the pack settings'
 * filter rules in the spike's form, a recipe taken out with every advancement naming it (a recipe
 * filtered alone fails the whole pack), an advancement's tree after it named, a loot table, the
 * project's own change going with it, one undo step, the way back, and the picker's step. The
 * "game" is MSM's own stand-in files at Minecraft's paths.
 */

import {
  createElement,
  createEmptyProject,
  findElement,
  type Project,
  type ResourceLocation,
  utf8,
} from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangeBanner, {
  BANNER_TAKE_OUT_KINDS,
  putBackTargetOf,
} from '../../../src/renderer/src/components/minecraft-files/banner/ChangeBanner';
import { MinecraftFilesDialog } from '../../../src/renderer/src/components/minecraft-files/MinecraftFilesDialog';
import { onOpenMinecraftFiles } from '../../../src/renderer/src/components/minecraft-files/open';
import { forgetTakeOutPlans } from '../../../src/renderer/src/components/minecraft-files/TakeOutStep';
import {
  advancementFacts,
  advancementsAfter,
  advancementsNaming,
  filterChange,
  filterRule,
  filterRules,
  isTakenOut,
  PACK_SETTINGS_KIND,
  packSettingsOf,
  planTakeOut,
  TAKE_OUT_KINDS,
  TAKE_OUT_ROUTES,
  takeOutWhat,
  withRules,
} from '../../../src/renderer/src/components/minecraft-files/take-out';
import type { MinecraftFilesHost } from '../../../src/renderer/src/components/minecraft-files/use-minecraft-files';
import {
  changeOf,
  type MinecraftChange,
} from '../../../src/renderer/src/minecraft-files/copy-model';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
} from '../../../src/renderer/src/session/minecraft-changes';
import { FILES, fakeHost, LISTING, newMinecraftSession, RECIPE, TARGET } from './fake-host';

vi.mock('../../../src/renderer/src/liveviews/BundleLiveView', () => ({
  default: () => <p data-testid="stub-live-view">view</p>,
}));

vi.setConfig({ testTimeout: 30_000 });
const SLOW = { timeout: 15_000 };

const json = (value: unknown) => utf8.encode(JSON.stringify(value));
const ADVANCEMENTS = TARGET.folders.data.advancement;
const adv = (path: string) => `data/minecraft/${ADVANCEMENTS}/${path}.json`;

/** MSM's own advancements at Minecraft's paths: a recipe one, a tab of three, and an odd one. */
const GAME: Record<string, Uint8Array> = {
  ...FILES,
  [adv('recipes/building_blocks/stone_bricks')]: json({
    parent: 'minecraft:recipes/root',
    criteria: {
      has_the_recipe: {
        trigger: 'minecraft:recipe_unlocked',
        conditions: { recipe: 'minecraft:stone_bricks' },
      },
    },
    rewards: { recipes: ['minecraft:stone_bricks'] },
  }),
  [adv('recipes/decorations/other')]: json({ rewards: { recipes: ['minecraft:other'] } }),
  [adv('recipes/misc/also_bricks')]: json({ rewards: { recipes: ['stone_bricks'] } }),
  [adv('story/root')]: json({ criteria: {} }),
  [adv('story/mine_stone')]: json({ parent: 'minecraft:story/root' }),
  [adv('story/upgrade_tools')]: json({ parent: 'minecraft:story/mine_stone' }),
  [adv('story/smelt_iron')]: json({ parent: 'minecraft:story/upgrade_tools' }),
};
const PATHS = Object.keys(GAME).filter((path) => path.startsWith('data/'));

const read = async (paths: readonly string[]) =>
  new Map(paths.map((path) => [path, GAME[path] ?? null] as const));

const recipeEntry = {
  kindId: 'minecraft:recipe',
  source: 'jar' as const,
  packPath: 'data/minecraft/recipe/stone_bricks.json',
  id: 'minecraft:stone_bricks',
};

function projectWith(...minecraft: ReturnType<typeof createElement>[]): Project {
  const project = createEmptyProject('Demo');
  project.namespaces.push({ name: 'demo', elements: [], assets: [] });
  project.namespaces.push({ name: 'minecraft', elements: minecraft, assets: [] });
  return project;
}

const now = () => '2026-12-10T00:00:00.000Z';

beforeEach(() => {
  forgetTakeOutPlans();
  window.msmMoreOptionsOpen = false;
});

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('the filter rules (S6)', () => {
  it('writes a file anchored at both ends, with or without .json, since the game finds a pattern anywhere (B1247 G5)', () => {
    expect(filterRule('data/minecraft/recipe/stone_bricks.json')).toEqual({
      namespace: '^minecraft$',
      path: '^recipe/stone_bricks(\\.json)?$',
    });
    expect(filterRule('data/minecraft/loot_table/blocks/dirt.json').path).toBe(
      '^loot_table/blocks/dirt(\\.json)?$',
    );
    // As the game reads it: found anywhere in the text.
    const path = new RegExp(filterRule('data/minecraft/recipe/stone.json').path);
    expect(path.test('recipe/stone.json')).toBe(true);
    expect(path.test('recipe/stone')).toBe(true);
    expect(path.test('recipe/stone_bricks.json')).toBe(false);
    expect(path.test('recipe/smooth_stone.json')).toBe(false);
    expect(
      new RegExp(filterRule('data/minecraft/recipe/a.b.json').path).test('recipe/aXb.json'),
    ).toBe(false);
  });

  it('counts a rule 1.5.32 wrote without anchors as the same rule, so Put back still finds it', () => {
    const old = { namespace: 'minecraft', path: 'recipe/stone_bricks(\\.json)?' };
    const data = { pack: { description: 'D' }, filter: { block: [old] } };
    const rule = filterRule('data/minecraft/recipe/stone_bricks.json');
    expect(filterRules(withRules(data, [rule], false))).toEqual([]);
    expect(filterRules(withRules(data, [rule], true))).toEqual([rule]);
  });

  it('adds and takes away rules, keeping the user’s own and dropping an empty filter', () => {
    const own = { namespace: 'demo', path: 'recipe/x' };
    const rule = filterRule('data/minecraft/recipe/stone_bricks.json');
    const added = withRules({ pack: { description: 'D' }, filter: { block: [own] } }, [rule], true);
    expect(filterRules(added)).toEqual([own, rule]);
    expect(filterRules(withRules(added, [rule], true))).toEqual([own, rule]);
    expect(withRules(withRules({ pack: {} }, [rule], true), [rule], false)).toEqual({ pack: {} });
  });

  it('takes out only recipes, advancements and loot tables of Minecraft’s jar', () => {
    expect(takeOutWhat(recipeEntry)).toBe('recipe');
    expect(takeOutWhat({ ...recipeEntry, kindId: 'minecraft:tag/block' })).toBeNull();
    expect(takeOutWhat({ ...recipeEntry, source: 'store' })).toBeNull();
    // The banner's own list of kinds is the same.
    expect([...BANNER_TAKE_OUT_KINDS].sort()).toEqual(Object.keys(TAKE_OUT_KINDS).sort());
  });
});

describe('what goes with it (S6)', () => {
  it('reads an advancement’s recipes and parent', () => {
    expect(
      advancementFacts({
        parent: 'story/root',
        rewards: { recipes: ['a'] },
        criteria: { x: { conditions: { recipe: 'minecraft:b' } } },
      }),
    ).toEqual({ parent: 'minecraft:story/root', recipes: ['minecraft:a', 'minecraft:b'] });
  });

  it('takes a recipe out with every advancement that names it', async () => {
    const plan = await planTakeOut(recipeEntry, TARGET, PATHS, read);
    expect(plan?.withIt).toEqual([
      'minecraft:recipes/building_blocks/stone_bricks',
      'minecraft:recipes/misc/also_bricks',
    ]);
    expect(plan?.packPaths).toEqual([
      recipeEntry.packPath,
      adv('recipes/building_blocks/stone_bricks'),
      adv('recipes/misc/also_bricks'),
    ]);
  });

  it('names everything after an advancement on its tree', async () => {
    const plan = await planTakeOut(
      {
        kindId: 'minecraft:advancement',
        source: 'jar',
        packPath: adv('story/mine_stone'),
        id: 'minecraft:story/mine_stone',
      },
      TARGET,
      PATHS,
      read,
    );
    expect(plan?.after).toEqual(['minecraft:story/smelt_iron', 'minecraft:story/upgrade_tools']);
    expect(plan?.packPaths).toEqual([adv('story/mine_stone')]);
    const index = new Map([['minecraft:a', { parent: 'minecraft:a', recipes: [] }]]);
    expect(advancementsAfter(index, 'minecraft:a')).toEqual([]);
    expect(advancementsNaming(index, 'minecraft:x')).toEqual([]);
  });
});

describe('one undo step (ADR 0150 D3)', () => {
  it('makes pack settings when there are none, and the way back removes the filter', () => {
    const project = projectWith();
    const items = filterChange(project, [recipeEntry.packPath], true);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      op: 'create',
      elementId: 'demo:pack',
      kind: PACK_SETTINGS_KIND,
      after: {
        pack: { description: 'Demo' },
        filter: { block: [filterRule(recipeEntry.packPath)] },
      },
    });
    expect(filterChange(project, [recipeEntry.packPath], false)).toEqual([]);
  });

  it('takes the project’s own change out with it in one undo step, and Undo brings both back', async () => {
    const session = await newMinecraftSession();
    const change = changeOf(
      {
        ...recipeEntry,
        path: recipeEntry.packPath,
        group: 'crafting',
        name: 'Bricks',
        how: 'replaces',
      } as never,
      json(RECIPE),
      session.snapshot.project,
    );
    await session.applyChangeset(change.items, change.label, { writes: [] });
    const project = () => session.snapshot.project as Project;
    const items = filterChange(project(), [recipeEntry.packPath], true, {
      id: 'minecraft:stone_bricks' as ResourceLocation,
      kind: 'minecraft:recipe',
    });
    expect(items.map((item) => [item.op, item.elementId])).toEqual([
      ['update', packSettingsOf(project())?.id],
      ['delete', 'minecraft:stone_bricks'],
    ]);
    await session.applyChangeset(items, 'Take Bricks out of the game', { writes: [] });
    expect(isTakenOut(project(), recipeEntry.packPath)).toBe(true);
    expect(
      findElement(project(), 'minecraft:stone_bricks' as ResourceLocation, 'minecraft:recipe'),
    ).toBeUndefined();
    expect(session.snapshot.undoLabel).toBe('Take Bricks out of the game');
    await session.undo();
    expect(isTakenOut(project(), recipeEntry.packPath)).toBe(false);
    expect(
      findElement(project(), 'minecraft:stone_bricks' as ResourceLocation, 'minecraft:recipe'),
    ).toBeDefined();
  });
});

/** The stand-in host with the advancements listed and read. */
function hostWith(project: Project) {
  const host = fakeHost({
    listing: {
      version: 'test',
      jar: [
        ...LISTING.jar,
        ...PATHS.filter((path) => path.includes(`/${ADVANCEMENTS}/`)).map((path) => ({
          path,
          size: 10,
        })),
      ],
      store: [...LISTING.store],
    },
    project,
  });
  const readFiles: MinecraftFilesHost['readFiles'] = async (paths) =>
    paths.map((path) => {
      const bytes = GAME[path];
      return bytes === undefined
        ? { path, ok: false as const, reason: 'not-found' as const }
        : { path, ok: true as const, bytes };
    });
  return { ...host, readFiles };
}

describe('the picker’s step (ADR 0150 D3)', () => {
  it('takes a picked recipe out with its advancements, in one step, and says where it works', async () => {
    const host = hostWith(projectWith());
    const onClose = vi.fn();
    render(
      <MinecraftFilesDialog
        host={host}
        readers={{ vanillaAssets: null, projectRoot: null }}
        onClose={onClose}
      />,
    );
    fireEvent.click(await screen.findByTestId('mc-files-group-crafting', {}, SLOW));
    fireEvent.click(
      await screen.findByTestId('mc-files-entry-data-minecraft-recipe-stone-bricks-json', {}, SLOW),
    );
    fireEvent.click(await screen.findByTestId('mc-files-take-out'));
    expect((await screen.findByTestId('mc-files-take-out-with')).textContent).toContain(
      'Goes with it',
    );
    expect(screen.getByTestId('mc-files-take-out-routes').textContent).toBe(TAKE_OUT_ROUTES);
    expect(screen.getByTestId('mc-files-take-out-words').textContent).toContain('recipe book');
    fireEvent.click(screen.getByTestId('mc-files-take-out-confirm'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change, done] = host.apply.mock.calls[0] as [MinecraftChange, string];
    expect(change.items).toHaveLength(1);
    expect(filterRules(change.items[0]?.after)).toEqual([
      filterRule(recipeEntry.packPath),
      filterRule(adv('recipes/building_blocks/stone_bricks')),
      filterRule(adv('recipes/misc/also_bricks')),
    ]);
    expect(change.opens).not.toHaveProperty('element');
    expect(done).toContain('taken out of the game');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a taken-out recipe as such and puts it back in the game', async () => {
    const settings = createElement({
      id: 'demo:pack',
      kind: PACK_SETTINGS_KIND,
      data: withRules(
        { pack: { description: 'Demo' } },
        [
          filterRule(recipeEntry.packPath),
          filterRule(adv('recipes/building_blocks/stone_bricks')),
          filterRule(adv('recipes/misc/also_bricks')),
        ],
        true,
      ),
      now,
    });
    const project = projectWith();
    project.namespaces[0]?.elements.push(settings);
    const host = hostWith(project);
    render(
      <MinecraftFilesDialog
        host={host}
        readers={{ vanillaAssets: null, projectRoot: null }}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByTestId('mc-files-group-crafting', {}, SLOW));
    fireEvent.click(
      await screen.findByTestId('mc-files-entry-data-minecraft-recipe-stone-bricks-json', {}, SLOW),
    );
    expect((await screen.findByTestId('mc-files-taken-out')).textContent).toContain('Taken out');
    fireEvent.click(screen.getByTestId('mc-files-put-back-in'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = host.apply.mock.calls[0] as [MinecraftChange, string];
    expect(change.items[0]).toMatchObject({ op: 'update', elementId: 'demo:pack' });
    expect(change.items[0]?.after).toEqual({ pack: { description: 'Demo' } });
  });
});

describe('the banner of a change (ADR 0150 D3, D8)', () => {
  function banner(record: MinecraftChangeRecord, project: Project) {
    const putBack = vi.fn(async () => undefined);
    const view: MinecraftChangesView = {
      mcVersion: 'test',
      records: [record],
      listed: true,
      readMinecraft: async () => null,
      readAsset: async () => null,
      putBack,
    };
    render(<ChangeBanner view={view} record={record} name="Bricks" project={project} />);
    return putBack;
  }

  it('offers Take it out on a recipe, opening the picker on it', async () => {
    const opened: unknown[] = [];
    const stop = onOpenMinecraftFiles((request) => opened.push(request));
    const recipe = createElement({
      id: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
      data: RECIPE,
      now,
    });
    banner(
      { packPath: recipeEntry.packPath, how: 'replaces', element: recipe.id },
      projectWith(recipe),
    );
    fireEvent.click(screen.getByTestId('minecraft-change-take-out'));
    await waitFor(() => expect(opened).toEqual([{ select: recipeEntry.packPath }]));
    stop();
  });

  it('offers no Take it out on a tag, and puts back by kind when the record names one', async () => {
    const tag = createElement({
      id: 'minecraft:logs',
      kind: 'minecraft:tag/item',
      data: { values: [] },
      now,
    });
    const record = {
      packPath: 'data/minecraft/tags/item/logs.json',
      how: 'adds-to' as const,
      element: tag.id,
      kind: 'minecraft:tag/item',
    };
    const putBack = banner(record, projectWith(tag));
    expect(screen.queryByTestId('minecraft-change-take-out')).toBeNull();
    fireEvent.click(screen.getByTestId('minecraft-change-put-back'));
    await waitFor(() =>
      expect(putBack).toHaveBeenCalledWith(
        { element: 'minecraft:logs', kind: 'minecraft:tag/item' },
        'Bricks',
      ),
    );
    expect(putBackTargetOf({ packPath: 'a.png', how: 'replaces', asset: 'a.png' })).toEqual({
      asset: 'a.png',
    });
  });
});
