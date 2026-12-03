// @vitest-environment happy-dom
/**
 * Where a plugin's command appears (ADR 0137 D2, D14; B846): the palette with the plugin's name
 * and keys, the toolbar's More menu, Help and More > Export under "From <plugin>", and a thing's
 * menu on Home; each one runs it.
 */

import type { Element, Project } from '@msm/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../src/renderer/src/components/CommandPalette';
import { MyThings } from '../../src/renderer/src/components/home/MyThings';
import { thingCards } from '../../src/renderer/src/components/home/things';
import {
  Toolbar,
  type ToolbarPluginCommand,
  type ToolbarProps,
} from '../../src/renderer/src/components/Toolbar';
import { openToolbarMenu } from './toolbar-menu';

afterEach(cleanup);

function toolbarProps(pluginCommands: readonly ToolbarPluginCommand[]): ToolbarProps {
  return {
    hasProject: true,
    canUndo: false,
    canRedo: false,
    undoLabel: undefined,
    redoLabel: undefined,
    saveDisabledReason: null,
    canAddElement: true,
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onSave: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onAddElement: vi.fn(),
    onExportZip: vi.fn(),
    pluginCommands,
  };
}

const command = (
  place: ToolbarPluginCommand['place'],
  onSelect: () => void,
): ToolbarPluginCommand => ({
  id: 'tools.board.hello',
  label: 'Say hello',
  pluginName: 'Board tools',
  place,
  reason: null,
  shortcut: 'Ctrl+Shift+H',
  onSelect,
});

describe('plugin commands in the app', () => {
  it('the palette shows the plugin’s name and keys beside the title and runs it', async () => {
    const run = vi.fn();
    render(
      <CommandPalette
        open
        onClose={vi.fn()}
        commands={[
          { id: 'save', title: 'Save', run: vi.fn() },
          {
            id: 'tools.board.hello',
            title: 'Say hello',
            source: 'Board tools',
            shortcut: 'Ctrl+Shift+H',
            run,
          },
        ]}
      />,
    );
    const option = screen.getByTestId('command-tools.board.hello');
    expect(option.textContent).toBe('Say helloBoard toolsCtrl+Shift+H');
    expect(screen.getByTestId('command-save').querySelector('[data-testid="command-source"]')).toBe(
      null,
    );
    await userEvent.setup().type(screen.getByTestId('command-palette-input'), 'say hel{Enter}');
    expect(run).toHaveBeenCalledOnce();
  });

  it('More, Help and More > Export list it under the plugin’s name', async () => {
    const more = vi.fn();
    const help = vi.fn();
    const exportIt = vi.fn();
    render(
      <Tooltip.Provider>
        <Toolbar
          {...toolbarProps([
            command('more', more),
            command('help', help),
            command('export', exportIt),
          ])}
        />
      </Tooltip.Provider>,
    );
    await openToolbarMenu();
    const inMore = screen.getByTestId('plugin-command-more-tools.board.hello');
    expect(inMore.textContent).toBe('Say helloCtrl+Shift+H');
    expect(screen.getByRole('group', { name: 'From Board tools' })).toBeTruthy();
    fireEvent.click(inMore);
    expect(more).toHaveBeenCalledOnce();

    await openToolbarMenu('toolbar-export-menu');
    fireEvent.click(screen.getByTestId('plugin-command-export-tools.board.hello'));
    expect(exportIt).toHaveBeenCalledOnce();

    await userEvent.setup().click(screen.getByTestId('toolbar-help'));
    expect(screen.getByText('From Board tools')).toBeTruthy();
    fireEvent.click(screen.getByTestId('plugin-command-help-tools.board.hello'));
    expect(help).toHaveBeenCalledOnce();
  });

  it('shows nothing of plugins without their commands', async () => {
    render(
      <Tooltip.Provider>
        <Toolbar {...toolbarProps([])} />
      </Tooltip.Provider>,
    );
    await openToolbarMenu();
    expect(screen.queryByText(/^From /)).toBeNull();
  });

  it('a thing’s menu on Home has the commands for its kind, with the plugin’s name', async () => {
    const element: Element = {
      id: 'ruby:lamp' as Element['id'],
      kind: 'msm:block',
      formatVersion: 1,
      data: { display_name: 'Lamp' },
      meta: { createdAt: '2026-01-01T00:00:00.000Z' },
    };
    const project = {
      name: 'Ruby',
      namespaces: [{ name: 'ruby', elements: [element], assets: [] }],
    } as unknown as Project;
    const onSelect = vi.fn();
    const asked: string[] = [];
    render(
      <MyThings
        project={project}
        cards={thingCards(project, {})}
        texturesFolder="textures"
        onOpen={vi.fn()}
        onRename={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        pluginItems={(card) => {
          asked.push(card.main.kind);
          return [
            { id: 'tools.board.mark', label: 'Mark it', pluginName: 'Board tools', onSelect },
          ];
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('my-thing-menu-ruby:lamp'));
    const item = await screen.findByTestId('my-thing-plugin-tools.board.mark');
    expect(item.textContent).toBe('Mark itBoard tools');
    await user.click(item);
    expect(onSelect).toHaveBeenCalledOnce();
    expect(asked).toContain('msm:block');
  });
});
