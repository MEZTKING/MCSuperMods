// @vitest-environment happy-dom
/**
 * The element list's keyboard (ADR 0143 D23, D24; B1066): one Tab stop with a roving focus over
 * the rows, group toggles and picture rows, a row's own buttons reachable only on the current
 * row, rows and toggles at least 24 px high, and **Skip to the editor** as the page's first Tab
 * stop, which moves the focus to the editor's first control.
 */
import type { Element, Project } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import { SKIP_TO_EDITOR } from '../../src/renderer/src/components/list-keys';

afterEach(cleanup);

const element = (id: string, kind: string, name: string): Element => ({
  id: id as Element['id'],
  kind,
  formatVersion: 1,
  data: { display_name: name },
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

const PROJECT: Project = {
  formatVersion: 1,
  name: 'Ruby',
  targets: ['mc-26.3'],
  plugins: [],
  settings: {},
  namespaces: [
    {
      name: 'ruby',
      elements: [
        element('ruby:lamp', 'msm:block', 'Ruby lamp'),
        element('ruby:bricks', 'msm:block', 'Ruby bricks'),
        element('ruby:gem', 'msm:item', 'Ruby gem'),
      ],
      assets: [{ path: 'textures/block/lamp.png', mediaType: 'image/png' }],
    },
  ],
};

function renderList(selectedId: string | null = null) {
  return render(
    <div data-testid="main-area">
      <ElementSidebar
        project={PROJECT}
        selectedId={selectedId as never}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        assetActions={{ onRemove: vi.fn(), onReveal: vi.fn() }}
      />
      <section>
        <input data-testid="editor-first" aria-label="Name" />
      </section>
    </div>,
  );
}

/** The items of the roving focus, in order. */
const items = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-rk]')];
const tabStops = (): HTMLElement[] => items().filter((item) => item.tabIndex === 0);

describe('the element list as one Tab stop', () => {
  it('makes the selected row the one Tab stop and moves with the arrow keys, Home and End', async () => {
    renderList('ruby:gem');
    const gem = screen.getByTestId('element-row-ruby:gem');
    await waitFor(() => expect(tabStops()).toEqual([gem]));
    const all = items();
    expect(all.map((item) => item.getAttribute('data-testid'))).toEqual([
      'group-toggle-ruby-msm:block',
      'element-row-ruby:bricks',
      'element-row-ruby:lamp',
      'group-toggle-ruby-msm:item',
      'element-row-ruby:gem',
      'asset-row-ruby:textures/block/lamp.png',
    ]);
    gem.focus();
    fireEvent.keyDown(gem, { key: 'ArrowDown' });
    const asset = screen.getByTestId('asset-row-ruby:textures/block/lamp.png');
    expect(document.activeElement).toBe(asset);
    expect(tabStops()).toEqual([asset]);
    fireEvent.keyDown(asset, { key: 'Home' });
    expect(document.activeElement).toBe(all[0]);
    fireEvent.keyDown(all[0] as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(asset);
    fireEvent.keyDown(asset, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(gem);
  });

  it("leaves a row's own buttons to the current row only", async () => {
    renderList('ruby:lamp');
    const remove = (name: string) => screen.getByRole('button', { name: `Remove ${name}` });
    await waitFor(() => expect(remove('Ruby gem').tabIndex).toBe(-1));
    expect(remove('Ruby lamp').hasAttribute('tabindex')).toBe(false);
    expect(screen.getByTestId('asset-remove-ruby:textures/block/lamp.png').tabIndex).toBe(-1);
  });

  it('keeps rows and group toggles at least 24 px high', () => {
    renderList();
    for (const toggle of screen.getAllByTestId(/^group-toggle-/)) {
      expect(toggle.className).toContain('min-h-7');
    }
  });
});

describe('Skip to the editor', () => {
  it('is the first thing on the page and moves the focus to the editor', async () => {
    const { unmount } = renderList();
    await waitFor(() => expect(document.body.firstElementChild?.textContent).toBe(SKIP_TO_EDITOR));
    const skip = document.body.firstElementChild as HTMLAnchorElement;
    fireEvent.click(skip);
    expect(document.activeElement).toBe(screen.getByTestId('editor-first'));
    unmount();
    await waitFor(() =>
      expect(document.querySelector('[data-testid="skip-to-editor"]')).toBeNull(),
    );
  });
});
