// @vitest-environment happy-dom

/**
 * The element list's menu (ADR 0161 D4 as found, ADR 0137 F2; B1459): opened by the mouse, the
 * context menu key and Shift+F10 (one `contextmenu`) and a row's More button, with its keys and
 * the focus given back, Rename and Duplicate through the shared handlers, plugin commands, Save
 * as a template… on one row or on rows picked with Ctrl and a click, and the list unchanged in
 * looks while nothing is picked.
 */

import type { Project, ResourceLocation } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginCommand } from '../../src/renderer/src/commands/plugin-commands';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import type { ElementMenuActions } from '../../src/renderer/src/components/element-menu/ElementMenu';
import { element, sampleProject } from './fixtures';

afterEach(cleanup);

const project = (): Project => ({
  ...sampleProject(),
  namespaces: [
    {
      name: 'demo',
      elements: [
        element('demo:ruby', 'msm:item', { name: 'Ruby' }),
        element('demo:ruby_block', 'msm:block', { name: 'Ruby block' }),
      ],
      assets: [],
    },
  ],
});

async function setup(actions: ElementMenuActions = {}, selectedId: ResourceLocation | null = null) {
  const onSelect = vi.fn();
  const onRemove = vi.fn();
  render(
    <ElementSidebar
      project={project()}
      selectedId={selectedId}
      onSelect={onSelect}
      onRemove={onRemove}
      menuActions={actions}
    />,
  );
  // The trigger is attached after first paint (`element-menu/attach.ts`).
  await vi.dynamicImportSettled();
  return { onSelect, onRemove };
}

const items = () => screen.getAllByRole('menuitem').map((item) => item.getAttribute('data-testid'));

describe('the element list’s menu (B1459)', () => {
  it('opens on a right-click with Open, Rename…, Duplicate, Save as a template…, plugins’ and Remove', async () => {
    const onRename = vi.fn();
    const onDuplicate = vi.fn();
    const onSaveAsTemplate = vi.fn();
    const onPlugin = vi.fn();
    const shine = { id: 'shine', title: 'Make it shine', elementKinds: ['msm:item'] };
    const other = { id: 'dull', title: 'Make it dull', elementKinds: ['msm:block'] };
    const plugins = [shine, other] as unknown as PluginCommand[];
    const { onRemove, onSelect } = await setup({
      onRename,
      onDuplicate,
      onSaveAsTemplate,
      plugins,
      onPlugin,
    });
    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), {
      clientX: 40,
      clientY: 50,
    });
    const menu = await screen.findByTestId('element-menu');
    expect(menu.style.left).toBe('40px');
    expect(menu.style.top).toBe('50px');
    expect(menu.getAttribute('aria-label')).toBe('Ruby');
    expect(items()).toEqual([
      'element-menu-open',
      'element-menu-rename',
      'element-menu-duplicate',
      'element-menu-save-template',
      'element-menu-plugin-shine',
      'element-menu-remove',
    ]);
    expect(screen.getByTestId('element-menu-save-template').textContent).toBe(
      'Save as a template…',
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('element-menu-rename'));
    expect(onRename.mock.calls[0]?.[0]).toMatchObject({ id: 'demo:ruby', kind: 'msm:item' });
    expect(screen.queryByTestId('element-menu')).toBeNull();

    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), { clientX: 1, clientY: 1 });
    await user.click(await screen.findByTestId('element-menu-duplicate'));
    expect(onDuplicate.mock.calls[0]?.[0]).toMatchObject({ id: 'demo:ruby', kind: 'msm:item' });

    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), { clientX: 1, clientY: 1 });
    await user.click(await screen.findByTestId('element-menu-plugin-shine'));
    expect(onPlugin).toHaveBeenCalledWith(shine, 'demo:ruby', 'msm:item');

    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), { clientX: 1, clientY: 1 });
    await user.click(await screen.findByTestId('element-menu-save-template'));
    expect(onSaveAsTemplate).toHaveBeenCalledWith([{ id: 'demo:ruby', kind: 'msm:item' }]);

    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), { clientX: 1, clientY: 1 });
    await user.click(await screen.findByTestId('element-menu-open'));
    expect(onSelect).toHaveBeenCalledWith('demo:ruby', 'msm:item');

    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby'), { clientX: 1, clientY: 1 });
    await user.click(await screen.findByTestId('element-menu-remove'));
    expect(onRemove).toHaveBeenCalledWith('demo:ruby', 'msm:item');
  });

  it('opens under the focused row on the context menu key or Shift+F10, moves with the arrows and gives the focus back on Escape', async () => {
    await setup({ onRename: vi.fn() });
    const row = screen.getByTestId('element-row-demo:ruby_block');
    row.focus();
    // The key's `contextmenu` has no pointer position (Chromium sends it to the focused row).
    fireEvent.contextMenu(row, { clientX: 0, clientY: 0 });
    const menu = await screen.findByTestId('element-menu');
    const box = row.closest('li')?.getBoundingClientRect();
    expect(menu.style.top).toBe(`${Math.max(0, box?.bottom ?? 0)}px`);
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('data-testid')).toBe('element-menu-open'),
    );
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(document.activeElement?.getAttribute('data-testid')).toBe('element-menu-rename');
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' });
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' });
    expect(document.activeElement?.getAttribute('data-testid')).toBe('element-menu-remove');
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByTestId('element-menu')).toBeNull();
    expect(document.activeElement).toBe(row);
    // Tab closes it too.
    fireEvent.contextMenu(row, { clientX: 0, clientY: 0 });
    await screen.findByTestId('element-menu');
    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' });
    expect(screen.queryByTestId('element-menu')).toBeNull();
  });

  it('opens from the open thing’s More button, and a press outside closes it', async () => {
    await setup({}, 'demo:ruby');
    const user = userEvent.setup();
    const more = screen.getByLabelText('More for Ruby');
    expect(more.getAttribute('aria-label')).toBe('More for Ruby');
    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    await user.click(more);
    await screen.findByTestId('element-menu');
    // Without the actions, only Open and Remove.
    expect(items()).toEqual(['element-menu-open', 'element-menu-remove']);
    await user.click(screen.getByTestId('sidebar-search'));
    expect(screen.queryByTestId('element-menu')).toBeNull();
  });

  it('saves the rows picked with Ctrl and a click as one template, without opening them', async () => {
    const onSaveAsTemplate = vi.fn();
    const { onSelect } = await setup({ onSaveAsTemplate });
    const user = userEvent.setup();
    await user.keyboard('{Control>}');
    await user.click(screen.getByTestId('element-row-demo:ruby'));
    await user.click(screen.getByTestId('element-row-demo:ruby_block'));
    await user.keyboard('{/Control}');
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByTestId('element-row-demo:ruby').hasAttribute('data-picked')).toBe(true);
    expect(screen.getByTestId('element-row-demo:ruby').style.outline).not.toBe('');
    fireEvent.contextMenu(screen.getByTestId('element-row-demo:ruby_block'), {
      clientX: 5,
      clientY: 5,
    });
    await user.click(await screen.findByTestId('element-menu-save-template'));
    // In the list's order (Blocks before Items).
    expect(onSaveAsTemplate).toHaveBeenCalledWith([
      { id: 'demo:ruby_block', kind: 'msm:block' },
      { id: 'demo:ruby', kind: 'msm:item' },
    ]);
    // The picking ends with the save.
    expect(screen.getByTestId('element-row-demo:ruby').getAttribute('data-picked')).toBeNull();
  });

  it('leaves a list with no selection and nothing picked as it looks: no More, no row marked', async () => {
    await setup();
    expect(document.querySelector('[data-more]')).toBeNull();
    expect(document.querySelector('[data-picked]')).toBeNull();
    expect(screen.queryByTestId('element-menu')).toBeNull();
    for (const row of document.querySelectorAll<HTMLElement>('[data-rk]')) {
      expect(row.style.outline).toBe('');
    }
    expect(screen.getByTestId('element-row-demo:ruby').className).toContain('border-transparent');
  });
});

describe('thingsOf (B1462)', () => {
  it('puts the row the menu was opened on first, then the other picked rows', async () => {
    const { thingsOf } = await import('../../src/renderer/src/components/element-menu/ElementMenu');
    document.body.innerHTML = `<nav>
      <div data-element-kind="minecraft:recipe" data-element-id="demo:ruby_tiles"><button data-picked>Recipe</button></div>
      <div data-element-kind="msm:block" data-element-id="demo:ruby_tiles"><button data-picked>Block</button></div>
      <div data-element-kind="msm:item" data-element-id="demo:other"><button>Other</button></div>
    </nav>`;
    const rows = [...document.querySelectorAll<HTMLElement>('[data-element-kind]')];
    const block = rows[1] as HTMLElement;
    expect(thingsOf(block)).toEqual([
      { id: 'demo:ruby_tiles', kind: 'msm:block' },
      { id: 'demo:ruby_tiles', kind: 'minecraft:recipe' },
    ]);
    expect(thingsOf(rows[2] as HTMLElement)).toEqual([{ id: 'demo:other', kind: 'msm:item' }]);
    document.body.innerHTML = '';
  });
});
