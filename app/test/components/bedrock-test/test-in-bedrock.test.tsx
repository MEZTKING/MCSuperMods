// @vitest-environment happy-dom
/**
 * Test in Bedrock's door (B1434; ADR 0160 D5): the toolbar in each edition and platform, the
 * door's presses through fake `bedrockDev` channels, Reload's words, Put it in a Bedrock world…
 * and Settings > Bedrock. A Java project's toolbar is unchanged: no door, Play shown, Export for
 * Bedrock… where it always was; a Both project keeps Play with the door after it (FX11).
 */

import type { Project } from '@msm/plugin-api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearBedrockFacts } from '../../../src/renderer/src/components/bedrock-export/gather';
import { BedrockSettingsSection } from '../../../src/renderer/src/components/bedrock-test/BedrockSettingsSection';
import { bedrockDoor } from '../../../src/renderer/src/components/bedrock-test/door';
import {
  TestInBedrock,
  type TestInBedrockSession,
} from '../../../src/renderer/src/components/bedrock-test/TestInBedrock';
import {
  bedrockDoorOf,
  TEST_IN_BEDROCK_WORDS,
} from '../../../src/renderer/src/components/bedrock-test/test-in-bedrock-words';
import { PlayControls } from '../../../src/renderer/src/components/play/PlayControls';
import { Toolbar, type ToolbarProps } from '../../../src/renderer/src/components/Toolbar';
import { connectPlay } from '../../../src/renderer/src/store/play-store';
import type {
  BedrockDevPlatform,
  BedrockDevStatus,
  BedrockDevWritten,
} from '../../../src/shared/bedrock-dev';
import type { BedrockExportPlatform } from '../../../src/shared/bedrock-export';
import { fakeBridge, fakeSession as fakePlaySession } from '../play-fixtures';
import { openToolbarMenu } from '../toolbar-menu';

let disconnect: (() => void) | null = null;

/** The Play store connected, so the Play controls show where they are wanted. */
function connect(): void {
  disconnect = connectPlay(fakePlaySession(), fakeBridge(), {
    notify: () => {},
    showProblems: () => {},
  });
}

afterEach(() => {
  cleanup();
  clearBedrockFacts();
  disconnect?.();
  disconnect = null;
});

const RECORD = {
  uuids: {
    behaviour: '11111111-1111-4111-8111-111111111111',
    behaviourData: '22222222-2222-4222-8222-222222222222',
    resources: '33333333-3333-4333-8333-333333333333',
    resourcesModule: '44444444-4444-4444-8444-444444444444',
  },
  version: [1, 0, 0],
};

const WINDOWS: BedrockDevStatus = {
  windows: true,
  folder: { kind: 'found', game: 'release', folder: 'C:/com.mojang', message: 'Found.' },
};
const LINUX: BedrockDevStatus = {
  windows: false,
  folder: { kind: 'not-windows', game: null, folder: null, message: 'Windows only.' },
};

const WRITTEN: BedrockDevWritten = {
  ok: true,
  packs: [
    { role: 'behaviour', name: 'Ruby Mod behaviour' },
    { role: 'resources', name: 'Ruby Mod resources' },
  ],
  recordJson: RECORD,
  firstTime: true,
  opened: true,
  problems: [{ severity: 'warning', code: 'bedrock.left-out', message: 'Its glow does not go.' }],
};

function fakeDev(status: BedrockDevStatus, extra: Partial<BedrockDevPlatform> = {}) {
  return {
    status: vi.fn(async () => status),
    test: vi.fn(async () => WRITTEN),
    reload: vi.fn(async () => ({ ...WRITTEN, firstTime: false, opened: false })),
    worlds: vi.fn(async () => ({
      ok: true as const,
      worlds: [
        { id: 'world-1', name: 'Ruby world', game: 'release' as const },
        { id: 'world-2', name: 'Test world', game: 'preview' as const },
      ],
    })),
    putInWorld: vi.fn(async () => ({
      ...WRITTEN,
      firstTime: false,
      opened: false,
      world: 'Test world',
      lists: ['world_behavior_packs.json', 'world_resource_packs.json'],
    })),
    chooseFolder: vi.fn(async () => ({ ok: true as const, ...WINDOWS })),
    useFoundFolder: vi.fn(async () => ({ ok: true as const, ...WINDOWS })),
    ...extra,
  } satisfies BedrockDevPlatform;
}

const exportPlatform = {
  facts: vi.fn(async () => ({
    ok: true as const,
    facts: { identifiers: {} } as never,
  })),
} as unknown as BedrockExportPlatform;

function fakeSession(settings: Record<string, unknown> = {}) {
  const project = {
    name: 'Ruby Mod',
    namespaces: [],
    settings,
    targets: ['mc-test'],
  } as unknown as Project;
  return {
    snapshot: { project, dirty: false },
    subscribe: () => () => undefined,
    target: { id: 'mc-test' },
    availableTargets: [{ id: 'mc-test' } as never],
    registry: { get: () => undefined },
    kindPlugins: new Map(),
    externalPlugins: [],
    applyChangeset: vi.fn(async () => undefined),
    save: vi.fn(async () => undefined),
  } satisfies TestInBedrockSession;
}

function door(platform: BedrockDevPlatform | undefined, session = fakeSession()) {
  const onExport = vi.fn();
  render(
    <Tooltip.Provider>
      <TestInBedrock
        session={session}
        onExport={onExport}
        platform={platform}
        exportPlatform={exportPlatform}
      />
    </Tooltip.Provider>,
  );
  return { onExport, session };
}

function toolbarProps(overrides: Partial<ToolbarProps> = {}): ToolbarProps {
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
    onExportForBedrock: vi.fn(),
    ...overrides,
  };
}

/** The Export submenu's entries' test ids, in order. */
async function exportEntries(): Promise<string[]> {
  await openToolbarMenu('toolbar-export-menu');
  const menu = (await screen.findByTestId('export-resource-zip')).parentElement as HTMLElement;
  return [...menu.querySelectorAll('[data-testid]')]
    .map((entry) => entry.getAttribute('data-testid') ?? '')
    .filter((id) => id.startsWith('export-'));
}

describe('the door chosen by the platform', () => {
  it('is Test in Bedrock on Windows, Export for Bedrock elsewhere, nothing before the answer', () => {
    expect(bedrockDoorOf(null)).toBe('checking');
    expect(bedrockDoorOf(WINDOWS)).toBe('test');
    expect(bedrockDoorOf(LINUX)).toBe('export');
  });
});

describe('the door the Bedrock surfaces hand to the toolbar', () => {
  it('is nothing in a Java project or without Export for Bedrock', () => {
    expect(bedrockDoor({ kind: 'off' }, fakeSession(), vi.fn())).toBeNull();
    expect(bedrockDoor({ kind: 'counting' }, fakeSession(), undefined)).toBeNull();
  });

  it('is the door, loaded on first render, in a Bedrock or Both project', async () => {
    const before = (globalThis as { msm?: unknown }).msm;
    (globalThis as { msm?: unknown }).msm = { bedrockDev: fakeDev(LINUX) };
    try {
      render(
        <Tooltip.Provider>
          {bedrockDoor({ kind: 'counting' }, fakeSession(), vi.fn())}
        </Tooltip.Provider>,
      );
      expect((await screen.findByTestId('bedrock-door-export')).textContent).toBe(
        'Export for Bedrock…',
      );
    } finally {
      (globalThis as { msm?: unknown }).msm = before;
    }
  });
});

describe('the toolbar in each edition', () => {
  it('a Java project: no door, Play shown, Export for Bedrock… where it was', async () => {
    connect();
    render(
      <Tooltip.Provider>
        <Toolbar {...toolbarProps()} />
      </Tooltip.Provider>,
    );
    expect(await screen.findByTestId('play-controls')).toBeTruthy();
    expect(screen.queryByTestId('bedrock-door')).toBeNull();
    expect(screen.queryByTestId('bedrock-door-export')).toBeNull();
    const entries = await exportEntries();
    expect(entries[0]).toBe('export-resource-zip');
    expect(entries).toContain('export-bedrock');
    expect(entries.indexOf('export-bedrock')).toBeGreaterThan(0);
  });

  it('a Bedrock project: the door in Play’s place, the Export menu unchanged', async () => {
    connect();
    render(
      <Tooltip.Provider>
        <Toolbar
          {...toolbarProps({
            bedrockDoor: <span data-testid="bedrock-door-slot">door</span>,
          })}
        />
      </Tooltip.Provider>,
    );
    expect(screen.getByTestId('bedrock-door-slot')).toBeTruthy();
    expect(screen.queryByTestId('play-controls')).toBeNull();
    const entries = await exportEntries();
    expect(entries[0]).toBe('export-resource-zip');
    expect(entries.filter((id) => id === 'export-bedrock')).toHaveLength(1);
  });

  it('a Both project: Play stays, the door beside it after it (FX11)', async () => {
    connect();
    const before = (globalThis as { msm?: unknown }).msm;
    (globalThis as { msm?: unknown }).msm = { bedrockDev: fakeDev(LINUX) };
    try {
      const session = fakeSession({ 'msm.edition': 'both' });
      render(
        <Tooltip.Provider>
          <Toolbar
            {...toolbarProps({
              bedrockDoor: bedrockDoor({ kind: 'counting' }, session, vi.fn(), PlayControls),
            })}
          />
        </Tooltip.Provider>,
      );
      const door = await screen.findByTestId('bedrock-door-export');
      const play = screen.getByTestId('play-controls');
      expect(play.compareDocumentPosition(door) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getAllByTestId('play-controls')).toHaveLength(1);
    } finally {
      (globalThis as { msm?: unknown }).msm = before;
    }
  });

  it('a Bedrock project: the door alone in Play’s place, from the surfaces (FX11)', async () => {
    connect();
    const before = (globalThis as { msm?: unknown }).msm;
    (globalThis as { msm?: unknown }).msm = { bedrockDev: fakeDev(LINUX) };
    try {
      const session = fakeSession({ 'msm.edition': 'bedrock' });
      render(
        <Tooltip.Provider>
          <Toolbar
            {...toolbarProps({
              bedrockDoor: bedrockDoor({ kind: 'counting' }, session, vi.fn(), PlayControls),
            })}
          />
        </Tooltip.Provider>,
      );
      expect(await screen.findByTestId('bedrock-door-export')).toBeTruthy();
      expect(screen.queryByTestId('play-controls')).toBeNull();
    } finally {
      (globalThis as { msm?: unknown }).msm = before;
    }
  });
});

describe('Test in Bedrock', () => {
  it('on Mac and Linux is Export for Bedrock… with the line of D5', async () => {
    const { onExport } = door(fakeDev(LINUX));
    const button = await screen.findByTestId('bedrock-door-export');
    expect(button.textContent).toBe('Export for Bedrock…');
    expect(screen.queryByTestId('bedrock-door-test')).toBeNull();
    fireEvent.click(button);
    expect(onExport).toHaveBeenCalledOnce();
    expect(TEST_IN_BEDROCK_WORDS.exportTip).toBe(
      'The add-on opens on any device where Bedrock can import it.',
    );
  });

  it('on Windows puts Export for Bedrock… first, then Test in Bedrock', async () => {
    const { onExport } = door(fakeDev(WINDOWS));
    const row = await screen.findByTestId('bedrock-door');
    const buttons = [...row.querySelectorAll('button')].map((button) => button.textContent);
    expect(buttons.slice(0, 2)).toEqual(['Export for Bedrock…', 'Test in Bedrock']);
    fireEvent.click(screen.getByTestId('bedrock-door-export'));
    expect(onExport).toHaveBeenCalledOnce();
  });

  it('on Windows writes the packs through main, keeps the new record and says the first time', async () => {
    const dev = fakeDev(WINDOWS);
    const { session } = door(dev);
    fireEvent.click(await screen.findByTestId('bedrock-door-test'));
    const dialog = await screen.findByTestId('bedrock-test-dialog');
    await within(dialog).findByTestId('bedrock-test-done');
    expect(dev.test).toHaveBeenCalledOnce();
    expect(vi.mocked(dev.test).mock.calls[0]?.[0]).toMatchObject({
      targetId: 'mc-test',
      projectName: 'Ruby Mod',
      output: 'folders',
    });
    expect(within(dialog).getByTestId('bedrock-test-done').textContent).toBe(
      TEST_IN_BEDROCK_WORDS.opened,
    );
    expect(within(dialog).getByTestId('bedrock-test-packs').textContent).toContain(
      'Ruby Mod behaviour',
    );
    expect(within(dialog).getByTestId('bedrock-test-first-time').textContent).toContain(
      TEST_IN_BEDROCK_WORDS.firstTime[0],
    );
    expect(dialog.textContent).toContain(TEST_IN_BEDROCK_WORDS.problems(1));
    expect(session.applyChangeset).toHaveBeenCalledWith([], TEST_IN_BEDROCK_WORDS.recordLabel, {
      settings: { 'msm.bedrock': RECORD },
    });
    expect(session.save).toHaveBeenCalledOnce();
  });

  it('keeps the record it already has without a new undo step', async () => {
    const dev = fakeDev(WINDOWS);
    const { session } = door(dev, fakeSession({ 'msm.bedrock': RECORD }));
    fireEvent.click(await screen.findByTestId('bedrock-door-test'));
    await screen.findByTestId('bedrock-test-done');
    expect(vi.mocked(dev.test).mock.calls[0]?.[0]).toMatchObject({ record: RECORD });
    expect(session.applyChangeset).not.toHaveBeenCalled();
  });

  it('says main’s refusal in its words', async () => {
    const message =
      'This computer has an older Bedrock that cannot load these add-ons. Update Minecraft Bedrock, then try again.';
    door(
      fakeDev(WINDOWS, {
        test: vi.fn(async () => ({ ok: false as const, code: 'update-bedrock' as const, message })),
      }),
    );
    fireEvent.click(await screen.findByTestId('bedrock-door-test'));
    expect((await screen.findByTestId('bedrock-test-failed')).textContent).toBe(message);
  });

  it('Reload writes again and says to leave the world and open it again', async () => {
    const dev = fakeDev(WINDOWS);
    door(dev);
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('bedrock-door-menu'));
    fireEvent.click(await screen.findByTestId('bedrock-door-reload'));
    const dialog = await screen.findByTestId('bedrock-test-dialog');
    await within(dialog).findByTestId('bedrock-test-reloaded');
    expect(dev.reload).toHaveBeenCalledOnce();
    expect(dev.test).not.toHaveBeenCalled();
    expect(dialog.textContent).toContain('Leave the world and open it again in Bedrock.');
    expect(dialog.textContent).toContain('If it does not change, close Bedrock and open it again.');
  });

  it('Put it in a Bedrock world… lists the worlds by name and puts the packs in the chosen one', async () => {
    const dev = fakeDev(WINDOWS);
    door(dev);
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('bedrock-door-menu'));
    fireEvent.click(await screen.findByTestId('bedrock-door-put-in-world'));
    const list = await screen.findByTestId('bedrock-test-worlds');
    expect(list.textContent).toContain('Ruby world');
    expect(list.textContent).toContain('Test world (Preview)');
    fireEvent.click(screen.getByTestId('bedrock-test-world-world-2'));
    fireEvent.click(screen.getByTestId('bedrock-test-put-in'));
    const done = await screen.findByTestId('bedrock-test-put-done');
    expect(done.textContent).toBe(TEST_IN_BEDROCK_WORDS.putDone('Test world'));
    expect(vi.mocked(dev.putInWorld).mock.calls[0]?.[0]).toMatchObject({
      worldId: 'world-2',
      output: 'folders',
    });
  });

  it('keeps the world list open with main’s words when the world is open in Bedrock', async () => {
    const message = 'Bedrock has this world open. Leave the world in Bedrock, then try again.';
    door(
      fakeDev(WINDOWS, {
        putInWorld: vi.fn(async () => ({ ok: false as const, code: 'open' as const, message })),
      }),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('bedrock-door-menu'));
    fireEvent.click(await screen.findByTestId('bedrock-door-put-in-world'));
    await screen.findByTestId('bedrock-test-worlds');
    fireEvent.click(screen.getByTestId('bedrock-test-put-in'));
    expect((await screen.findByTestId('bedrock-test-world-error')).textContent).toBe(message);
    expect(screen.getByTestId('bedrock-test-worlds')).toBeTruthy();
  });
});

describe('Settings > Bedrock', () => {
  it('shows the folder found, chooses another and goes back to the one found', async () => {
    const chosen: BedrockDevStatus = {
      windows: true,
      folder: { kind: 'chosen', game: 'chosen', folder: 'D:/Bedrock', message: 'Chosen.' },
    };
    const dev = fakeDev(WINDOWS, {
      chooseFolder: vi.fn(async () => ({ ok: true as const, ...chosen })),
    });
    render(<BedrockSettingsSection platform={dev} />);
    await waitFor(() =>
      expect(screen.getByTestId('settings-bedrock-status').textContent).toBe('Found.'),
    );
    expect(screen.getByTestId('settings-bedrock-folder').textContent).toBe('C:/com.mojang');
    expect(screen.queryByTestId('settings-bedrock-use-found')).toBeNull();
    fireEvent.click(screen.getByTestId('settings-bedrock-choose'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-bedrock-folder').textContent).toBe('D:/Bedrock'),
    );
    fireEvent.click(screen.getByTestId('settings-bedrock-use-found'));
    await waitFor(() => expect(dev.useFoundFolder).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByTestId('settings-bedrock-status').textContent).toBe('Found.'),
    );
  });
});
