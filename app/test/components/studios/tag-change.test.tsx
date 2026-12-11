// @vitest-environment happy-dom
/**
 * The Tag Studio on a change of one of Minecraft's tags (ADR 0150 D3, D6; B1228; spike S5):
 * Minecraft's entries from the user's game, each to keep or take out, the user's additions, the
 * change written without `replace` while it only adds and with `replace: true` once one of
 * Minecraft's entries is taken out, and the sentence saying other mods' entries go too. Minecraft's
 * tag here is MSM's own stand-in list.
 */

import { createElement, type Json, utf8 } from '@msm/core';
import { defaultTargetId } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { editList, TagStudio } from '../../../src/renderer/src/studios/TagStudio';
import {
  changeData,
  MinecraftTagContext,
  TAG_ADDS_WORDS,
  TAG_REPLACES_WORDS,
  tagChangeParts,
  tagPackPath,
} from '../../../src/renderer/src/studios/tag/minecraft-tag';

vi.mock('../../../src/renderer/src/liveviews/data/tag/TagMembers', () => ({
  TagMembersView: () => <p>Everything in it</p>,
  default: () => null,
}));

afterEach(cleanup);

const MINECRAFT = ['minecraft:oak_log', 'minecraft:birch_log', '#minecraft:spruce_logs'];
const PATH = 'data/minecraft/tags/item/logs.json';

function show(data: Json, id = 'minecraft:logs') {
  const onChange = vi.fn();
  const element = createElement({
    id: id as `${string}:${string}`,
    kind: 'minecraft:tag/item',
    data,
    now: () => '2026-12-10T00:00:00.000Z',
  });
  const read = vi.fn(async (path: string) =>
    path === PATH ? utf8.encode(JSON.stringify({ values: MINECRAFT })) : null,
  );
  const view = render(
    <MinecraftTagContext.Provider value={{ tagsFolder: 'tags', read }}>
      <TagStudio
        data={data}
        registry="item"
        onChange={onChange}
        live={{
          project: {
            formatVersion: 1,
            name: 'D',
            targets: [],
            plugins: [],
            settings: {},
            namespaces: [],
          },
          element,
          mcVersion: null,
          registryIds: null,
        }}
      />
    </MinecraftTagContext.Provider>,
  );
  return { onChange, read, view };
}

describe('a change of Minecraft’s tag (ADR 0150 D3)', () => {
  it('reads Minecraft’s list from its own path', () => {
    expect(tagPackPath({ id: 'minecraft:logs', kind: 'minecraft:tag/item' }, 'tags')).toBe(PATH);
    expect(tagPackPath({ id: 'minecraft:mineable/axe', kind: 'minecraft:tag/block' }, 'tags')).toBe(
      'data/minecraft/tags/block/mineable/axe.json',
    );
  });

  it('works out the parts and writes replace only when something is taken out (S5)', () => {
    const adds = tagChangeParts(MINECRAFT, { values: ['demo:ruby_log'] });
    expect(adds.minecraft.every((member) => member.kept)).toBe(true);
    expect(adds.added).toEqual(['demo:ruby_log']);
    expect(adds.replaces).toBe(false);
    const kept = new Set(['minecraft:oak_log', '#minecraft:spruce_logs']);
    expect(changeData(MINECRAFT, kept, ['demo:ruby_log'])).toEqual({
      replace: true,
      values: ['minecraft:oak_log', '#minecraft:spruce_logs', 'demo:ruby_log'],
    });
    const all = new Set(adds.minecraft.map((member) => member.id));
    expect(changeData(MINECRAFT, all, ['demo:ruby_log'])).toEqual({ values: ['demo:ruby_log'] });
    const replaced = tagChangeParts(MINECRAFT, {
      replace: true,
      values: ['minecraft:oak_log', 'demo:ruby_log'],
    });
    expect(replaced.minecraft.map((member) => member.kept)).toEqual([true, false, false]);
    expect(replaced.added).toEqual(['demo:ruby_log']);
    expect(editList(['a'], '/values/-', 'b')).toEqual(['a', 'b']);
    expect(editList(['a', 'b'], '/values/0', undefined)).toEqual(['b']);
    expect(editList(['a'], '/values', ['c'])).toEqual(['c']);
  });

  it('shows Minecraft’s entries and takes one out with replace and the sentence', async () => {
    const { onChange } = show({ values: ['demo:ruby_log'] });
    const entries = await screen.findAllByTestId('tag-minecraft-entry');
    expect(entries).toHaveLength(3);
    expect(screen.getByTestId('tag-change-line').textContent).toBe(TAG_ADDS_WORDS);
    fireEvent.click(screen.getByLabelText('Take Birch log out'));
    expect(onChange).toHaveBeenCalledWith('', {
      replace: true,
      values: ['minecraft:oak_log', '#minecraft:spruce_logs', 'demo:ruby_log'],
    });
  });

  it('says a list with something taken out also drops other mods’ entries, and puts one back', async () => {
    const { onChange } = show({ replace: true, values: ['minecraft:oak_log'] });
    const line = await screen.findByTestId('tag-change-line');
    expect(line.textContent).toBe(TAG_REPLACES_WORDS);
    expect(line.textContent).toContain('other mods');
    const entries = screen.getAllByTestId('tag-minecraft-entry');
    expect(entries.map((entry) => entry.getAttribute('data-kept'))).toEqual([
      'true',
      'false',
      'false',
    ]);
    fireEvent.click(screen.getByLabelText('Put Birch log back'));
    expect(onChange).toHaveBeenCalledWith('', {
      replace: true,
      values: ['minecraft:oak_log', 'minecraft:birch_log'],
    });
  });

  it('takes an addition away, keeping Minecraft’s list whole', async () => {
    const { onChange } = show({ values: ['demo:ruby_log'] });
    await screen.findAllByTestId('tag-minecraft-entry');
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/^Remove .*ruby log/i));
    });
    expect(onChange).toHaveBeenCalledWith('', { values: [] });
  });

  it('edits the user’s own tag as before, reading nothing', async () => {
    const { read } = show({ values: ['demo:ruby_log'] }, 'demo:logs');
    expect(await screen.findByTestId('tag-studio-member-0')).toBeTruthy();
    expect(screen.queryByTestId('tag-change')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('reads Minecraft’s list through the window’s reader once, not again on every render', async () => {
    const readFiles = vi.fn(async (_version: string, paths: readonly string[]) =>
      paths.map((path) =>
        path === PATH
          ? { path, ok: true as const, bytes: utf8.encode(JSON.stringify({ values: MINECRAFT })) }
          : { path, ok: false as const, reason: 'not-found' as const },
      ),
    );
    const holder = window as unknown as { msm?: unknown };
    const before = holder.msm;
    holder.msm = { minecraft: { readFiles } };
    const snapshot = useUiStore.getState().snapshot;
    useUiStore.setState({
      snapshot: { project: { targets: [defaultTargetId] } } as never,
    });
    try {
      const element = createElement({
        id: 'minecraft:logs',
        kind: 'minecraft:tag/item',
        data: { values: [] },
        now: () => '2026-12-10T00:00:00.000Z',
      });
      render(
        <TagStudio
          data={element.data}
          registry="item"
          onChange={vi.fn()}
          live={{
            project: {
              formatVersion: 1,
              name: 'D',
              targets: [defaultTargetId],
              plugins: [],
              settings: {},
              namespaces: [],
            },
            element,
            mcVersion: null,
            registryIds: null,
          }}
        />,
      );
      expect(await screen.findAllByTestId('tag-minecraft-entry')).toHaveLength(3);
      expect(readFiles).toHaveBeenCalledTimes(1);
    } finally {
      holder.msm = before;
      useUiStore.setState({ snapshot });
    }
  });
});
