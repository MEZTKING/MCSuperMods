// @vitest-environment happy-dom

/**
 * B1227: Minecraft's text files as line lists. The splash list reads Minecraft's `splashes.txt`
 * (MSM's own stand-in lines), edits it without writing anything, and **Save my lines** writes the
 * whole file at Minecraft's own path in one step; the user's change opens on its own lines; a
 * request can name the file to open on; the splash is drawn as the title screen draws it, still under
 * reduced motion.
 */

import { createEmptyProject, type Project, utf8 } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MinecraftFilesDialog } from '../../../src/renderer/src/components/minecraft-files/MinecraftFilesDialog';
import {
  fileOf,
  isLinesFile,
  linesDiff,
  linesOf,
  splashScale,
} from '../../../src/renderer/src/components/minecraft-files/texts/lines';
import type { MinecraftChange } from '../../../src/renderer/src/minecraft-files/copy-model';
import { fakeHost } from './fake-host';

vi.setConfig({ testTimeout: 30_000 });
const SLOW = { timeout: 15_000 };

afterEach(cleanup);

/** A project that already changes the splashes, with MSM's own lines in its file. */
function changedProject(): Project {
  const project = createEmptyProject('Demo');
  project.namespaces.push({
    name: 'minecraft',
    elements: [],
    assets: [{ path: 'texts/splashes.txt', mediaType: 'text/plain' }] as never,
  });
  return project;
}

describe('text files as lines (B1227)', () => {
  it('reads and writes lines, and counts what changed', () => {
    expect(linesOf(utf8.encode('One\r\nTwo\n'))).toEqual(['One', 'Two']);
    expect(new TextDecoder().decode(fileOf(['One', 'Two']))).toBe('One\nTwo\n');
    expect(new TextDecoder().decode(fileOf([]))).toBe('');
    expect(linesDiff(['A', 'B'], ['B', 'C', 'D'])).toEqual({ added: 2, takenOut: 1 });
    expect(isLinesFile({ role: 'texts', packPath: 'assets/minecraft/texts/end.txt' })).toBe(true);
    expect(isLinesFile({ role: 'texts', packPath: 'assets/minecraft/texts/credits.json' })).toBe(
      false,
    );
  });

  it("works out the splash's size as the title screen does: pulsing, smaller when longer", () => {
    expect(splashScale(68, null)).toBeCloseTo(1.8, 5);
    expect(splashScale(68, 250)).toBeCloseTo(1.7, 5);
    expect(splashScale(168, null)).toBeLessThan(splashScale(68, null));
  });

  it('opens the splash list on Change, writes nothing until Save, then one step', async () => {
    // Reduced motion: the splash stands still.
    const reduce = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    } as never);
    const host = fakeHost();
    const onClose = vi.fn();
    render(
      <MinecraftFilesDialog
        host={host}
        readers={{ vanillaAssets: null, projectRoot: null }}
        request={{ group: 'words' }}
        onClose={onClose}
      />,
    );
    fireEvent.click(
      await screen.findByTestId('mc-files-entry-assets-minecraft-texts-splashes-txt', {}, SLOW),
    );
    fireEvent.click(screen.getByTestId('mc-files-change'));
    const first = await screen.findByTestId('texts-line-0', {}, SLOW);
    expect((first as HTMLInputElement).value).toBe('Made by MSM!');
    expect(screen.getByTestId('splash-drawing').getAttribute('data-moving')).toBe('false');
    fireEvent.change(first, { target: { value: 'Made with care!' } });
    fireEvent.click(screen.getByTestId('texts-add'));
    fireEvent.change(screen.getByTestId('texts-line-2'), { target: { value: 'A third' } });
    fireEvent.click(screen.getByTestId('texts-out-1'));
    expect(screen.getByTestId('texts-count').textContent).toBe('2 lines: 2 added, 2 taken out.');
    expect(host.apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('texts-save'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = host.apply.mock.calls[0] as [MinecraftChange, string];
    expect(change.items).toMatchObject([
      { op: 'asset', asset: { namespace: 'minecraft', path: 'texts/splashes.txt' } },
    ]);
    const item = change.items[0] as { asset: { bytes: Uint8Array } };
    expect(new TextDecoder().decode(item.asset.bytes)).toBe('Made with care!\nA third\n');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    reduce.mockRestore();
  });

  it("opens the user's change on its own lines and saves it as a write over the file", async () => {
    const host = fakeHost({ project: changedProject() });
    render(
      <MinecraftFilesDialog
        host={host}
        readers={{
          vanillaAssets: null,
          projectRoot: null,
          readProject: async (path) =>
            path === 'assets/minecraft/texts/splashes.txt' ? utf8.encode('Mine!\n') : null,
        }}
        request={{ select: 'assets/minecraft/texts/splashes.txt' }}
        onClose={vi.fn()}
      />,
    );
    const first = await screen.findByTestId('texts-line-0', {}, SLOW);
    expect((first as HTMLInputElement).value).toBe('Mine!');
    expect((screen.getByTestId('texts-save') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(first, { target: { value: 'Mine, changed!' } });
    fireEvent.click(screen.getByTestId('texts-save'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = host.apply.mock.calls[0] as [MinecraftChange, string];
    expect(change.items).toEqual([]);
    expect(change.writes).toMatchObject([{ namespace: 'minecraft', path: 'texts/splashes.txt' }]);
  });
});
