// @vitest-environment happy-dom
/**
 * B742: the hub's Story tab once `msm:story` is listed: the mod's stories first (a story opens
 * through the Studio registry beside the list), **Make a new story**, New here? and the tab's why,
 * all in plain words.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameHub from '../../../../../src/renderer/src/gamehub/GameHub';
import { useHubStore } from '../../../../../src/renderer/src/gamehub/hub-store';
import { useUiStore } from '../../../../../src/renderer/src/store/ui-store';
import { element } from '../../../fixtures';
import { expectPlain } from '../../../plain-sweep';

const reset = (): void => {
  cleanup();
  localStorage.clear();
  useHubStore.setState({
    open: false,
    projectKey: null,
    tab: 'game',
    catalogue: false,
    chosen: {},
  });
  useUiStore.setState({ selectedId: null, selectedPointer: null, selectedRange: null });
};
beforeEach(reset);
afterEach(reset);

const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

const STORY = element('demo:lost_key' as ResourceLocation, 'msm:story', {
  name: 'The lost key',
  tab: { title: 'The lost key', description: '', icon: 'minecraft:tripwire_hook' },
  start: 'command',
  steps: [
    {
      id: 'a',
      title: 'Begin',
      description: '',
      hidden: false,
      when: { type: 'given' },
      does: [],
      toast: true,
      announce: false,
    },
  ],
  repeatable: false,
});

describe('the Story tab', () => {
  it('lists the stories, makes a new one and is in plain words', () => {
    const onMakeNew = vi.fn();
    render(
      <GameHub
        project={projectOf(STORY)}
        root="/mods/story"
        studio={<p data-testid="fake-studio">The Studio</p>}
        onMakeNew={onMakeNew}
      />,
    );
    fireEvent.mouseDown(screen.getByTestId('game-hub-tab-story'));
    const view = screen.getByTestId('game-hub-tab-story-view');
    expect(screen.getByTestId('game-hub-new-here-story').textContent).toContain(
      'A story is a list of steps players finish in order',
    );
    const stories = screen.getByTestId('game-hub-group-stories');
    expect(
      within(stories)
        .getAllByTestId('game-hub-item')
        .map((item) => item.textContent),
    ).toEqual(['The lost key']);
    expect(screen.getByTestId('game-hub-studio-empty').textContent).toBe(
      'Pick a story, goal or dialog on the left to change it here.',
    );
    expectPlain(view);
    fireEvent.click(within(stories).getByTestId('game-hub-item'));
    expect(useUiStore.getState().selectedId).toBe('demo:lost_key');
    fireEvent.click(screen.getByTestId('game-hub-make-stories'));
    expect(onMakeNew).toHaveBeenCalledWith('msm:story');
  });
});
