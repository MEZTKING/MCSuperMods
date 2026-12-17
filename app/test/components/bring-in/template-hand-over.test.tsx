// @vitest-environment happy-dom
/**
 * Bring in's dialog hands a template saved as `.zip` to **Open a template…** (ADR 0161 D4 as
 * found; B1460): main's reader names it `msm-template` with its path, and the dialog gives way to
 * the card on that file; a pack `.zip` still comes in as before.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BringInDialog } from '../../../src/renderer/src/components/bring-in/BringInDialog';
import { modNameError } from '../../../src/renderer/src/components/NewProjectDialog';
import { madeUpContext, madeUpDataPack, stubBringIn } from './fixture';

afterEach(cleanup);

/** Main's templates: the file opens as a template not checked by MCSuperMods. */
const templates = {
  openFile: vi.fn(async () => ({
    ok: true as const,
    opened: {
      handle: 'h1',
      fileName: 'ann.ruby-tools-1.0.0.zip',
      sha256: 'b'.repeat(64),
      size: 10,
      source: 'file' as const,
      manifest: {
        formatVersion: 1 as const,
        id: 'ann.ruby-tools',
        title: 'Ruby tools',
        description: 'A ruby block with its item.',
        category: 'Blocks',
        version: '1.0.0',
        author: 'Ann',
        licence: 'CC-BY-4.0' as const,
        madeWith: '9.9.0',
        targets: ['mc-26.4'],
        editions: ['java' as const],
        plugins: {},
        elements: { 'msm:block': 1 },
        hasScripts: false,
      },
      picture: null,
      kept: false,
    },
  })),
  keep: vi.fn(),
};

function renderDialog(platform: ReturnType<typeof stubBringIn>, path: string) {
  const onClose = vi.fn();
  render(
    <BringInDialog
      platform={platform}
      context={madeUpContext()}
      openMod={null}
      nameError={modNameError}
      mcVersion="26.4"
      testBuild
      start={{ type: 'path', path }}
      templates={templates}
      onClose={onClose}
    />,
  );
  return { onClose };
}

describe('a template .zip through Bring in (B1460)', () => {
  it('opens the card of Open a template… on the file and closes', async () => {
    const path = '/home/msm/Downloads/ann.ruby-tools-1.0.0.zip';
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: 'This is a template made with MCSuperMods. It opens with Open a template….',
      kind: 'msm-template',
      path,
    }));
    const { onClose } = renderDialog(platform, path);
    expect((await screen.findByTestId('open-template-heading')).textContent).toBe(
      'Not checked by MCSuperMods',
    );
    expect(templates.openFile).toHaveBeenCalledWith({ path });
    expect(screen.queryByTestId('bring-in-dialog')).toBeNull();
    await userEvent.setup().click(screen.getByText('Cancel'));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('still brings in a pack .zip', async () => {
    const platform = stubBringIn(madeUpDataPack());
    renderDialog(platform, '/home/msm/Downloads/pack.zip');
    expect(await screen.findByTestId('bring-in-review')).toBeTruthy();
    expect(screen.queryByTestId('open-template')).toBeNull();
  });
});
