// @vitest-environment happy-dom

/**
 * The plugins' tools on Try it's tools strip (B856): each with its name, its plugin's name and a
 * stand-in picture; a click asks the plugin and its line appears in What happened.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TryItToolHost } from '../../../src/renderer/src/tryit/plugin-tools';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { fakeSession } from './tryit-fixture';

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

function host(): TryItToolHost & { callApp: ReturnType<typeof vi.fn> } {
  return {
    subscribe: () => () => {},
    states: [{ id: 'tools.board', name: 'Board tools' }],
    appPoints: () => [
      { pluginId: 'tools.board', entry: { data: { id: 'tools.board.wave', name: 'Wave' } } },
    ],
    pictures: () => ({}),
    callApp: vi.fn(async () => [{ type: 'say', text: 'Hello from the board' }]),
    userAction: () => 'action-1',
  };
}

describe('plugin tools on the strip', () => {
  it('shows the tool with its plugin and does what it answers', async () => {
    const fake = fakeSession();
    const tools = host();
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={() => {}}
        onTestInMinecraft={() => {}}
        webgl={false}
        pluginTools={tools}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    const button = screen.getByTestId('tryit-plugin-tool-tools.board.wave');
    expect(button.textContent).toBe('Wave');
    expect(button.getAttribute('aria-label')).toBe('Wave, from Board tools');
    expect(button.querySelector('[data-testid="tryit-plugin-tool-standin"]')).not.toBeNull();
    fireEvent.click(button);
    await waitFor(() =>
      expect(
        screen.getAllByTestId('tryit-log-line').map((line) => line.textContent),
      ).toContainEqual(expect.stringContaining('Board tools: Hello from the board')),
    );
    expect(tools.callApp).toHaveBeenCalledWith(
      'tools.board',
      'tryItTool',
      expect.arrayContaining(['tools.board.wave']),
    );
    const [, , args] = tools.callApp.mock.calls[0] as [string, string, unknown[]];
    expect(args[2]).toMatchObject({ language: 'en-GB', action: 'action-1' });
  });
});
