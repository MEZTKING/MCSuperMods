// @vitest-environment happy-dom
/**
 * Bedrock projects in the app (ADR 0163 D7; B1496): **Move to another Minecraft version** refuses
 * a version without Bedrock facts for a mod made for Bedrock or both (a Java mod as before), the
 * Add dialog in such a mod starts on the first template that goes to Bedrock (ADR 0160 F11), and
 * in a mod made for Bedrock alone the window's Play and Reload go to Test in Bedrock's door, or
 * say why (ADR 0160 F14).
 */

import type { Project, UpgradeReport } from '@msm/core';
import type { ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type BedrockRuns,
  madeForBedrockOnly,
  playInBedrock,
} from '../../src/renderer/src/bedrock-project/start';
import { clearBedrockFacts } from '../../src/renderer/src/components/bedrock-export/gather';
import type { TemplateMark } from '../../src/renderer/src/components/bedrock-marks/marks';
import { firstGoing } from '../../src/renderer/src/components/bedrock-marks/preselect';
import {
  TestInBedrock,
  type TestInBedrockSession,
} from '../../src/renderer/src/components/bedrock-test/TestInBedrock';
import { TEST_IN_BEDROCK_WORDS } from '../../src/renderer/src/components/bedrock-test/test-in-bedrock-words';
import { NewElementDialog } from '../../src/renderer/src/components/NewElementDialog';
import {
  type MoveReport,
  UpgradeTargetDialog,
} from '../../src/renderer/src/components/UpgradeTargetDialog';
import type { LoadBedrockFacts } from '../../src/renderer/src/components/wizard/edition-choice';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import type { BedrockDevPlatform, BedrockDevStatus } from '../../src/shared/bedrock-dev';
import type { BedrockExportPlatform } from '../../src/shared/bedrock-export';

/** The Add dialog's choice in a Bedrock mod, worked out by a stand-in. */
const preselect = vi.hoisted(() => ({
  first: vi.fn(async (): Promise<string | undefined> => undefined),
}));
vi.mock('../../src/renderer/src/components/bedrock-marks/preselect', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  firstForBedrock: preselect.first,
}));

afterEach(() => {
  cleanup();
  clearBedrockFacts();
  useUiStore.setState({ snapshot: null });
  preselect.first.mockReset();
});

const base = builtInTargets[0]?.target as TargetFacts;
const version = (id: string): TargetFacts => ({
  ...base,
  id,
  mcVersion: id.slice(3),
  channel: 'release',
});

// Move to another Minecraft version ----------------------------------------------------------

/** A report with nothing in it, from `from` to `to`. */
function emptyReport(from: string, to: string): UpgradeReport {
  return {
    from: { targetId: `mc-${from}`, mcVersion: from },
    to: { targetId: `mc-${to}`, mcVersion: to },
    changed: [],
    done: [],
    todo: [],
    players: { rows: [], changes: [], exports: [] },
    added: { total: 0, byKind: {} },
    inGame: { checks: [], standing: [] },
    untouched: { total: 0, byArea: {} },
  };
}

/** `mc-99.0` makes Bedrock add-ons (the plan's invented version); `mc-98.0` does not. */
const factsOf: LoadBedrockFacts = async (targetId) =>
  targetId === 'mc-99.0'
    ? {
        identifiers: {
          pattern: '^[a-z0-9_]+$',
          replaced: [],
          replacement: '_',
          reserved: ['minecraft'],
          maxLength: null,
        },
      }
    : null;

function modFor(edition: string | undefined): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [],
    plugins: [],
    settings: edition === undefined ? {} : { 'msm.edition': edition },
    targets: ['mc-97.0'],
  } as unknown as Project;
}

function renderMove(edition: string | undefined, facts = vi.fn(factsOf)) {
  const ask = vi.fn(
    async (id: string): Promise<MoveReport> => ({
      report: emptyReport('97.0', id.slice(3)),
      migration: { changes: [], problems: [] },
    }),
  );
  const onMove = vi.fn();
  render(
    <UpgradeTargetDialog
      currentTargetId="mc-97.0"
      targets={[version('mc-99.0'), version('mc-98.0'), version('mc-97.0')]}
      project={modFor(edition)}
      report={ask}
      onMove={onMove}
      onCancel={() => {}}
      bedrockFacts={facts}
    />,
  );
  return { ask, onMove, facts, user: userEvent.setup() };
}

const MOVE_REFUSAL =
  'This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it. Make it a Java mod first.';

describe('a move of a mod made for Bedrock (ADR 0163 D7)', () => {
  it('refuses a version without Bedrock facts in words, asks no dry run and cannot move', async () => {
    const { ask, onMove, user } = renderMove('bedrock');
    await user.click(screen.getByTestId('upgrade-target-mc-98.0'));
    expect((await screen.findByTestId('upgrade-target-no-bedrock')).textContent).toBe(MOVE_REFUSAL);
    const move = screen.getByTestId('upgrade-target-dialog-submit') as HTMLButtonElement;
    expect(move.disabled).toBe(true);
    expect(screen.queryByTestId('upgrade-target-preview')).toBeNull();
    await waitFor(() => expect(ask).not.toHaveBeenLastCalledWith('mc-98.0', expect.anything()));
    await user.click(move);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('moves a mod for both to a version that makes Bedrock add-ons', async () => {
    const { onMove, user } = renderMove('both');
    await user.click(screen.getByTestId('upgrade-target-mc-99.0'));
    const move = screen.getByTestId('upgrade-target-dialog-submit') as HTMLButtonElement;
    await waitFor(() => expect(move.disabled).toBe(false));
    expect(screen.queryByTestId('upgrade-target-no-bedrock')).toBeNull();
    await user.click(move);
    expect(onMove).toHaveBeenCalledWith('mc-99.0', expect.anything());
  });

  it('leaves a Java mod’s move as it was, asking for no Bedrock facts', async () => {
    const { facts, onMove, user } = renderMove(undefined);
    await user.click(screen.getByTestId('upgrade-target-mc-98.0'));
    const move = screen.getByTestId('upgrade-target-dialog-submit') as HTMLButtonElement;
    await waitFor(() => expect(move.disabled).toBe(false));
    expect(screen.queryByTestId('upgrade-target-no-bedrock')).toBeNull();
    await user.click(move);
    expect(onMove).toHaveBeenCalledWith('mc-98.0', expect.anything());
    expect(facts).not.toHaveBeenCalled();
  });
});

// The Add dialog's first choice ----------------------------------------------------------------

const template = (id: string, kind = 'msm:thing'): ElementTemplate => ({
  id,
  kind,
  title: id,
  description: `A ${id}.`,
  category: 'Things',
  data: () => ({}),
});

describe('the Add dialog in a mod made for Bedrock (ADR 0160 F11)', () => {
  it('takes the first template that goes to Bedrock, in the order shown', () => {
    const templates = [template('java_first'), template('changes'), template('goes')];
    const marks = new Map<string, TemplateMark>([
      ['java_first', { mark: 'java-only', words: 'Bedrock has none.' }],
      ['changes', { mark: 'changes' }],
      ['goes', { mark: 'goes' }],
    ]);
    expect(firstGoing(templates, marks)).toBe('changes');
    marks.set('changes', { mark: 'java-only' });
    expect(firstGoing(templates, marks)).toBe('goes');
    expect(firstGoing([template('java_first')], marks)).toBeUndefined();
    expect(firstGoing([template('unmarked')], marks)).toBeUndefined();
  });

  function addDialog(edition: string | undefined) {
    useUiStore.setState({
      snapshot: {
        project: {
          settings: edition === undefined ? {} : { 'msm.edition': edition },
          namespaces: [],
        },
      } as never,
    });
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={[template('java_first'), template('goes'), template('other')]}
        kindDefault={() => undefined}
        target={base}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
  }
  const checked = (id: string) =>
    (screen.getByTestId(`template-${id}`) as HTMLInputElement).checked;

  it('preselects the first template that goes to Bedrock in a Bedrock or Both mod', async () => {
    preselect.first.mockResolvedValue('goes');
    addDialog('both');
    await waitFor(() => expect(checked('goes')).toBe(true));
    expect(preselect.first).toHaveBeenCalledTimes(1);
  });

  it('keeps a template the user chose first', async () => {
    let answer: (id: string) => void = () => undefined;
    preselect.first.mockImplementation(
      () =>
        new Promise((done) => {
          answer = done;
        }),
    );
    addDialog('bedrock');
    await waitFor(() => expect(preselect.first).toHaveBeenCalled());
    await userEvent.setup().click(screen.getByTestId('template-other'));
    await act(async () => answer('goes'));
    expect(checked('other')).toBe(true);
  });

  it('leaves a Java mod on the first template, asking nothing', async () => {
    addDialog(undefined);
    await new Promise((done) => setTimeout(done, 20));
    expect(checked('java_first')).toBe(true);
    expect(preselect.first).not.toHaveBeenCalled();
  });
});

// Play and Reload in a mod made for Bedrock alone ----------------------------------------------

describe('Play and Reload in a mod made for Bedrock alone (ADR 0160 F14)', () => {
  it('goes to Bedrock only in a mod made for Bedrock alone; Both keeps Java’s Play', () => {
    expect(madeForBedrockOnly(modFor('bedrock'))).toBe(true);
    expect(madeForBedrockOnly(modFor('both'))).toBe(false);
    expect(madeForBedrockOnly(modFor(undefined))).toBe(false);
    expect(madeForBedrockOnly(null)).toBe(false);
  });

  it('runs the door’s Test in Bedrock and Reload, and says why without a door', () => {
    const run = vi.fn();
    expect(playInBedrock({ run }, 'test')).toBeUndefined();
    expect(playInBedrock({ run }, 'reload')).toBeUndefined();
    expect(run.mock.calls).toEqual([['test'], ['reload']]);
    expect(playInBedrock({ why: TEST_IN_BEDROCK_WORDS.notWindows }, 'test')).toBe(
      'Test in Bedrock works on Windows. Export for Bedrock… makes an add-on that opens on any device where Bedrock can import it.',
    );
    expect(playInBedrock({}, 'reload')).toBe(
      'Your mod is made for Bedrock, and Test in Bedrock is not available here.',
    );
  });

  const status = (windows: boolean): BedrockDevStatus => ({
    windows,
    folder: windows
      ? { kind: 'found', game: 'release', folder: 'C:/com.mojang', message: 'Found.' }
      : { kind: 'not-windows', game: null, folder: null, message: 'Windows only.' },
  });
  const written = {
    ok: true as const,
    packs: [],
    recordJson: { version: [1, 0, 0] },
    firstTime: false,
    opened: true,
    problems: [],
  };
  function dev(windows: boolean): BedrockDevPlatform {
    return {
      status: vi.fn(async () => status(windows)),
      test: vi.fn(async () => written),
      reload: vi.fn(async () => written),
      worlds: vi.fn(),
      putInWorld: vi.fn(),
      chooseFolder: vi.fn(),
      useFoundFolder: vi.fn(),
    } as unknown as BedrockDevPlatform;
  }
  const session = {
    snapshot: {
      project: { name: 'Ruby', namespaces: [], settings: {}, targets: ['mc-test'] },
      dirty: false,
    },
    subscribe: () => () => undefined,
    target: { id: 'mc-test' },
    availableTargets: [{ id: 'mc-test' }],
    registry: { get: () => undefined },
    kindPlugins: new Map(),
    externalPlugins: [],
    applyChangeset: vi.fn(async () => undefined),
    save: vi.fn(async () => undefined),
  } as unknown as TestInBedrockSession;
  const exportPlatform = {
    facts: vi.fn(async () => ({ ok: true as const, facts: { identifiers: {} } as never })),
  } as unknown as BedrockExportPlatform;

  it('fills the runs on Windows, so Play writes the packs and Reload writes them again', async () => {
    const runs: BedrockRuns = {};
    const platform = dev(true);
    const { unmount } = render(
      <TestInBedrock
        session={session}
        onExport={vi.fn()}
        platform={platform}
        exportPlatform={exportPlatform}
        runs={runs}
      />,
    );
    await waitFor(() => expect(runs.run).toBeDefined());
    expect(runs.why).toBeUndefined();
    await act(async () => playInBedrock(runs, 'test'));
    await waitFor(() => expect(platform.test).toHaveBeenCalledTimes(1));
    await screen.findByTestId('bedrock-test-close');
    await userEvent.setup().click(screen.getByTestId('bedrock-test-close'));
    await act(async () => playInBedrock(runs, 'reload'));
    await waitFor(() => expect(platform.reload).toHaveBeenCalledTimes(1));
    unmount();
    expect(runs.run).toBeUndefined();
  });

  it('says why on Mac and Linux, where the door is Export for Bedrock… alone', async () => {
    const runs: BedrockRuns = {};
    render(
      <TestInBedrock
        session={session}
        onExport={vi.fn()}
        platform={dev(false)}
        exportPlatform={exportPlatform}
        runs={runs}
      />,
    );
    await waitFor(() => expect(runs.why).toBe(TEST_IN_BEDROCK_WORDS.notWindows));
    expect(runs.run).toBeUndefined();
  });
});
