// @vitest-environment happy-dom
/**
 * The licence warning on every export and share route this brief reaches (ADR 0151 D13, B1253):
 * the Fabric mod jar, the Java project, the map, the Paper plugin's card and the modpack's build
 * each show "This mod holds files from …" for a mod holding brought-in files whose licence asks
 * something, and nothing for an open licence; the export buttons stay as they are. Pack settings'
 * **Credit** shows each source with its licence and **Remove this credit** behind a confirm.
 */

import { createEmptyProject, type Json, type Project, utf8 } from '@msm/core';
import { checkPaperPlugin } from '@msm/exporters/paper-plugin';
import type { OutputFile } from '@msm/plugin-api';
import { builtInTargets, targetById } from '@msm/targets';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setCreditSession } from '../../src/renderer/src/bring-in/credit';
import {
  SOURCE_SETTING,
  type SourceRecord,
  sourceRecordJson,
} from '../../src/renderer/src/bring-in/source-record';
import { ExportFabricJarDialog } from '../../src/renderer/src/components/ExportFabricJarDialog';
import { ExportJavaProjectDialog } from '../../src/renderer/src/components/ExportJavaProjectDialog';
import ExportMapDialog from '../../src/renderer/src/components/ExportMapDialog';
import { paperCard } from '../../src/renderer/src/components/export-paper-model';
import type { PaperPluginPreview } from '../../src/renderer/src/session/project-session';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { CREDIT_WORDS, PackCredit } from '../../src/renderer/src/studios/PackSettings';
import type { MapsPlatform } from '../../src/shared/platform';

afterEach(() => {
  cleanup();
  act(() => useUiStore.setState({ snapshot: null }));
  setCreditSession(null);
});

/** A made-up record: MSM's own names and links, nobody's real pack. */
function record(id: string, overrides: Partial<SourceRecord> = {}): SourceRecord {
  return {
    name: 'Made-up Pack',
    authors: ['Test Author'],
    link: 'https://example.invalid/made-up-pack',
    version: '1.0.0',
    licence: { id, url: 'https://example.invalid/licence' },
    sha512: 'ab'.repeat(64),
    fileName: 'made-up-pack.zip',
    kind: 'datapack',
    broughtIn: '2026-12-11T12:00:00.000Z',
    ...overrides,
  };
}

function modWith(...records: SourceRecord[]): Project {
  const base = createEmptyProject('Made-up Mod', { targets: ['mc-26.3'] });
  const value: Json =
    records.length === 1
      ? sourceRecordJson(records[0] as SourceRecord)
      : records.map((each) => sourceRecordJson(each));
  return { ...base, settings: { [SOURCE_SETTING]: value } };
}

function open(project: Project): void {
  act(() => useUiStore.setState({ snapshot: { project } as never }));
}

const ARR = 'LicenseRef-All-Rights-Reserved';
const WARNING =
  'This mod holds files from Made-up Pack by Test Author (All rights reserved). Ask Test Author before you share what you made from it.';

describe('the licence warning on each export route', () => {
  it('shows in the Fabric mod jar dialog, and not for an open licence', async () => {
    open(modWith(record(ARR)));
    const onExport = vi.fn();
    const { unmount } = render(
      <ExportFabricJarDialog options={[]} onExport={onExport} onClose={vi.fn()} />,
    );
    expect((await screen.findByTestId('fabric-jar-licence')).textContent).toBe(WARNING);
    expect(screen.getByRole('button', { name: 'Export…' })).toBeTruthy();
    unmount();
    open(modWith(record('MIT')));
    render(<ExportFabricJarDialog options={[]} onExport={onExport} onClose={vi.fn()} />);
    await act(async () => {
      await import('../../src/renderer/src/bring-in/licences');
    });
    expect(screen.queryByTestId('fabric-jar-licence')).toBeNull();
  });

  it('shows in the Java project dialog, one line a source', async () => {
    open(
      modWith(
        record(ARR),
        record('CC-BY-4.0', { name: 'Second Pack', sha512: 'cd'.repeat(64) }),
        record('CC0-1.0', { name: 'Third Pack', sha512: 'ef'.repeat(64) }),
      ),
    );
    render(<ExportJavaProjectDialog scripts={[]} onExport={vi.fn()} onClose={vi.fn()} />);
    const lines = (await screen.findAllByTestId('java-project-licence')).map(
      (line) => line.textContent,
    );
    expect(lines).toEqual([
      WARNING,
      'This mod holds files from Second Pack by Test Author (CC BY 4.0). Its licence asks you to name Test Author wherever you share it.',
    ]);
  });

  it('shows in Export as a map', async () => {
    open(modWith(record(ARR)));
    const target = targetById('mc-26.3')?.target;
    if (target === undefined) throw new Error('mc-26.3 is missing');
    const maps = {
      listWorlds: async () => [],
      exportMap: vi.fn(),
      listStructureSaves: async () => [],
      readStructureSave: async () => new Uint8Array(),
    } as unknown as MapsPlatform;
    render(
      <ExportMapDialog
        maps={maps}
        target={target}
        namespace="made_up"
        projectName="Made-up Mod"
        build={vi.fn()}
        onDone={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect((await screen.findByTestId('export-map-licence')).textContent).toBe(WARNING);
  });

  it('is a warning on the Paper plugin’s card, never a refusal', () => {
    const paper = builtInTargets.find((bundle) => bundle.target.paper !== undefined)?.target;
    if (paper === undefined) throw new Error('no target has Paper');
    const files: OutputFile[] = [
      {
        path: 'data/made_up/function/start.mcfunction',
        contents: utf8.encode('say start\n') as unknown as Json,
        layer: 'datapack',
      },
    ];
    const preview: PaperPluginPreview = {
      check: checkPaperPlugin({ files, target: paper, elementOf: () => undefined }),
      fileName: 'made_up-1.0.0-paper.jar',
    };
    const card = paperCard(preview, modWith(record(ARR)));
    expect(card.warnings).toContain(WARNING);
    expect(card.ok).toBe(preview.check.ok);
    expect(paperCard(preview, modWith(record('MIT'))).warnings).not.toContain(WARNING);
  });
});

describe('Pack settings’ Credit', () => {
  it('shows nothing for a mod with no brought-in files', () => {
    render(<PackCredit project={createEmptyProject('Made-up Mod')} />);
    expect(screen.queryByTestId('pack-credit')).toBeNull();
  });

  it('shows each source with its licence, Read the licence and where it came from', () => {
    render(<PackCredit project={modWith(record(ARR))} />);
    const credit = screen.getByTestId('pack-credit');
    expect(credit.textContent).toContain('Made-up Pack 1.0.0 by Test Author');
    expect(credit.textContent).toContain('Brought in on 11 December 2026.');
    expect(screen.getByTestId('pack-credit-licence').textContent).toContain(
      'All rights reserved. You may change it for your own game. Ask Test Author before you share what you made from it.',
    );
    expect(screen.getByRole('link', { name: 'Read the licence' })).toBeTruthy();
    expect(screen.getByRole('link', { name: CREDIT_WORDS.cameFrom })).toBeTruthy();
    // No session registered (a preview): no Remove button.
    expect(screen.queryByTestId('pack-credit-remove')).toBeNull();
  });

  it('removes a credit only after the confirm, through the session', async () => {
    const applyChangeset = vi.fn(async () => ({}) as never);
    setCreditSession({ applyChangeset });
    const mod = modWith(record(ARR));
    render(<PackCredit project={mod} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('pack-credit-remove'));
    expect(screen.getByTestId('pack-credit-confirm').textContent).toContain(
      CREDIT_WORDS.removeConfirm,
    );
    await user.click(screen.getByTestId('pack-credit-keep'));
    expect(applyChangeset).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('pack-credit-remove'));
    await user.click(screen.getByTestId('pack-credit-remove-yes'));
    expect(applyChangeset).toHaveBeenCalledWith([], 'Remove the credit', {
      settings: { [SOURCE_SETTING]: [] },
    });
  });
});
