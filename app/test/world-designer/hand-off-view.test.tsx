// @vitest-environment happy-dom
/**
 * Hand off's screen (ADR 0139 D9; B925): **See the files** lists the design's files and opens
 * one read only under **Made by the world design <name>**, which refuses edits; **Make them my
 * own files** shows its one-way sentence before it acts, and only then asks the host.
 */
import { createElement, createEmptyProject, type Element, type Json } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HandOff, ONE_WAY_SENTENCE } from '../../src/renderer/src/studios/world-designer/HandOff';
import {
  type HandOffElement,
  type WorldDesignerHost,
  WorldDesignerHostContext,
} from '../../src/renderer/src/studios/world-designer/host';
import { BUTTON_WORDS } from '../../src/renderer/src/studios/world-designer/words';
import { refusedEditSentence } from '../../src/renderer/src/studios/worldgen/MadeByDesign';

const NOW = () => '2026-12-06T12:00:00.000Z';
const target = builtInTargets[0]?.target as Target;

function setUp(host: WorldDesignerHost | null) {
  const data = { ...(structuredClone(WORLD_DESIGN_BLANK) as Record<string, Json>) };
  data.display_name = 'Sunny Isles';
  const element = createElement({ id: 'isles:sunny', kind: 'msm:world_design', data, now: NOW });
  const project = createEmptyProject('Sunny', { targets: [target.id] });
  project.namespaces.push({ name: 'isles', elements: [element as Element], assets: [] });
  const onChange = vi.fn();
  const view = (
    <HandOff project={project} element={element as Element} target={target} onChange={onChange} />
  );
  render(
    host === null ? (
      view
    ) : (
      <WorldDesignerHostContext.Provider value={host}>{view}</WorldDesignerHostContext.Provider>
    ),
  );
  return { onChange };
}

afterEach(cleanup);

describe('Hand off', () => {
  it('has search words on every new button', () => {
    for (const id of ['see_files', 'make_own_files', 'open_designer']) {
      expect(BUTTON_WORDS[id]?.words.length, id).toBeGreaterThan(0);
    }
  });

  it('See the files opens a file read only, which refuses edits', async () => {
    const { onChange } = setUp(null);
    fireEvent.click(screen.getByTestId('hand-off-see-files'));
    const files = await screen.findAllByTestId('hand-off-file');
    expect(files.length).toBeGreaterThan(3);
    const settings = files.find((file) =>
      file.getAttribute('data-file')?.includes('/noise_settings/'),
    ) as HTMLElement;
    expect(screen.getByRole('region', { name: /Land settings/ })).toBeTruthy();
    fireEvent.click(settings);

    const view = screen.getByTestId('design-file-view');
    expect(view.getAttribute('data-read-only')).toBe('true');
    expect(screen.getByTestId('made-by-design').textContent).toContain(
      'Made by the world design Sunny Isles',
    );
    const text = screen.getByTestId('design-file-text') as HTMLTextAreaElement;
    expect(text.readOnly).toBe(true);
    const before = text.value;
    expect(JSON.parse(before)).toHaveProperty('sea_level');
    // No field of the view can be edited, and a key press says why.
    expect(view.querySelectorAll('input, select, textarea:not([readonly])')).toHaveLength(0);
    fireEvent.keyDown(text, { key: 'a' });
    expect(screen.getByTestId('design-file-refused').textContent).toBe(
      refusedEditSentence('Sunny Isles'),
    );
    expect(text.value).toBe(before);
    expect(onChange).not.toHaveBeenCalled();

    // Open the World designer brings the controls back (the list closes).
    fireEvent.click(screen.getByTestId('made-by-design-open'));
    expect(screen.queryByTestId('design-file-view')).toBeNull();
    expect(screen.queryByTestId('hand-off-files')).toBeNull();
  });

  it('Make them my own files says it is one way before it acts', async () => {
    const calls: [string, readonly HandOffElement[]][] = [];
    setUp({ makeOwnFiles: (id, elements) => calls.push([id, elements]) });
    fireEvent.click(screen.getByTestId('hand-off-make-own'));
    expect(screen.getByTestId('hand-off-one-way').textContent).toBe(ONE_WAY_SENTENCE);
    expect(calls).toHaveLength(0);

    fireEvent.click(screen.getByTestId('hand-off-confirm-no'));
    expect(screen.queryByTestId('hand-off-confirm')).toBeNull();
    expect(calls).toHaveLength(0);

    fireEvent.click(screen.getByTestId('hand-off-make-own'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('hand-off-confirm-yes'));
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    const [id, elements] = calls[0] as [string, readonly HandOffElement[]];
    expect(id).toBe('isles:sunny');
    expect(elements.find((entry) => entry.id === 'isles:sunny')?.kind).toBe(
      'minecraft:worldgen/world_preset',
    );
    expect(elements.some((entry) => entry.kind === 'msm:world_design')).toBe(false);
  });

  it('says so when the host cannot make the files', async () => {
    setUp(null);
    fireEvent.click(screen.getByTestId('hand-off-make-own'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('hand-off-confirm-yes'));
    });
    expect(screen.getByTestId('hand-off-problem').textContent).toMatch(/only in an open mod/);
  });

  it('reports a refusal from the session and changes nothing', async () => {
    setUp({
      makeOwnFiles: () => {
        throw new Error('No element with id "isles:sunny" exists.');
      },
    });
    fireEvent.click(screen.getByTestId('hand-off-make-own'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('hand-off-confirm-yes'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('hand-off-problem').textContent).toMatch(/^Nothing changed:/),
    );
  });
});
