// @vitest-environment happy-dom
/**
 * **Export for Bedrock…** (ADR 0155 D1, D9, D12; B1312): the card **What Bedrock gets** and the
 * **Left out** list from a fake plan, in plain words; **Show**; More options (the layout, the
 * version, **New UUIDs**) reaching main's requests; the first export passing the card's UUIDs,
 * the record written once and bumped by the next export; a closed save dialog said nothing, a
 * refusal said; **Show in folder** and **Open in Minecraft** by the export's id. A fake platform
 * and a made-up mod only.
 */
import type { Json, Project } from '@msm/core';
import {
  type BedrockAddonPlan,
  type BedrockAddonRecord,
  nextRecord,
  readRecord,
  recordJson,
} from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, TargetFacts } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportBedrockDialog } from '../../../src/renderer/src/components/bedrock-export/ExportBedrockDialog';
import {
  BEDROCK_WORDS,
  cardCounts,
  leftOutRows,
  parseVersion,
  summaryLine,
  versionHigher,
} from '../../../src/renderer/src/components/bedrock-export/export-bedrock-model';
import { clearBedrockFacts } from '../../../src/renderer/src/components/bedrock-export/gather';
import type {
  BedrockExportBuildAnswer,
  BedrockExportPlatform,
  BedrockExportRequest,
} from '../../../src/shared/bedrock-export';
import { expectPlain } from '../plain-sweep';

afterEach(cleanup);
beforeEach(() => {
  clearBedrockFacts();
  try {
    globalThis.localStorage?.clear();
  } catch {
    // No storage: More options starts closed.
  }
});

const UUIDS: BedrockAddonRecord['uuids'] = {
  behaviour: '11111111-1111-4111-8111-111111111111',
  behaviourData: '22222222-2222-4222-8222-222222222222',
  resources: '33333333-3333-4333-8333-333333333333',
  resourcesModule: '44444444-4444-4444-8444-444444444444',
};

const ruby = { id: 'ruby_mod:ruby', kind: 'msm:item' };
const lamp = { id: 'ruby_mod:ruby_lamp', kind: 'msm:block' };
const boar = { id: 'ruby_mod:moss_boar', kind: 'msm:entity' };
const door = { id: 'ruby_mod:ruby_door', kind: 'msm:block' };
const win = { id: 'ruby_mod:first_ruby', kind: 'minecraft:advancement' };

/** A fake plan of a made-up mod, with the record main would write. */
function fakePlan(record: BedrockAddonRecord): BedrockAddonPlan {
  return {
    goes: [ruby],
    goesWithChanges: [lamp, boar],
    leftOut: [
      { element: door, reason: 'needs-code', words: 'Doors need code on Bedrock.' },
      {
        element: boar,
        part: 'its swim animation',
        reason: 'not-yet',
        words: 'Export to Bedrock does not write it yet.',
      },
      {
        element: lamp,
        part: 'its sound',
        reason: 'not-checked',
        words: 'Bedrock’s sound groups are not checked yet.',
      },
    ],
    record,
    elements: [
      {
        ...win,
        name: 'First ruby',
        bedrockId: 'ruby_mod:first_ruby',
        part: 'other',
        status: 'left-out',
      },
      {
        ...lamp,
        name: 'Ruby lamp',
        bedrockId: 'ruby_mod:ruby_lamp',
        part: 'blocks',
        status: 'changes',
      },
      {
        ...door,
        name: 'Ruby door',
        bedrockId: 'ruby_mod:ruby_door',
        part: 'blocks',
        status: 'left-out',
      },
      {
        ...boar,
        name: 'Moss boar',
        bedrockId: 'ruby_mod:moss_boar',
        part: 'mobs',
        status: 'changes',
      },
      { ...ruby, name: 'Ruby', bedrockId: 'ruby_mod:ruby', part: 'items', status: 'goes' },
    ],
    counts: {
      blocks: 1,
      items: 1,
      recipes: 0,
      loot: 0,
      pictures: 0,
      sounds: 0,
      words: 0,
      mobs: 1,
      functions: 0,
      structures: 0,
      other: 0,
    },
    shared: { pictures: 3, sounds: 1, languages: 2 },
    bedrockVersion: '26.60',
    notes: [],
  };
}

/** What main would write for a request, as the exporter's record rules say. */
function recordFor(request: BedrockExportRequest): BedrockAddonRecord {
  const previous = readRecord(request.record);
  return nextRecord({
    ...(previous === undefined ? {} : { previous }),
    ...(request.newUuids === true ? { renew: true } : {}),
    uuids: request.uuids ?? UUIDS,
    ...(request.version === undefined ? {} : { version: request.version }),
  });
}

interface Fake extends BedrockExportPlatform {
  plans: BedrockExportRequest[];
  builds: BedrockExportRequest[];
  buildAnswer?: (request: BedrockExportRequest) => BedrockExportBuildAnswer;
}

function fakePlatform(): Fake {
  const fake: Fake = {
    plans: [],
    builds: [],
    facts: vi.fn(async () => ({ ok: true as const, facts: {} as BedrockAddonFacts })),
    plan: vi.fn(async (request: BedrockExportRequest) => {
      fake.plans.push(request);
      return { ok: true as const, plan: fakePlan(recordFor(request)) };
    }),
    build: vi.fn(async (request: BedrockExportRequest) => {
      fake.builds.push(request);
      if (fake.buildAnswer !== undefined) return fake.buildAnswer(request);
      const record = recordFor(request);
      return {
        ok: true as const,
        exportId: `bedrock-${fake.builds.length}`,
        output: request.output,
        written: [
          { name: 'MSM Bedrock report.txt', bytes: 900 },
          { name: 'Ruby Mod.mcaddon', bytes: 20_480 },
        ],
        report: 'MSM Bedrock report\n',
        plan: fakePlan(record),
        record,
        recordJson: recordJson(record),
        canOpenInMinecraft: true,
        problems: [],
      };
    }),
    previewElement: vi.fn(async () => ({
      ok: false as const,
      code: 'failed' as const,
      message: '',
    })),
    openInMinecraft: vi.fn(async () => ({ ok: true as const })),
    showInFolder: vi.fn(async () => ({ ok: true as const })),
  };
  return fake;
}

function project(settings: Record<string, Json> = {}): Project {
  return {
    formatVersion: 1,
    name: 'Ruby Mod',
    namespaces: [{ name: 'ruby_mod', elements: [], assets: [] }],
    targets: ['mc-26.3'],
    plugins: [],
    settings,
  };
}

function renderDialog(
  platform: Fake,
  options: { project?: Project; onRecord?: (record: Json) => void } = {},
) {
  const onRecord = vi.fn(options.onRecord ?? (() => {}));
  const onShowElement = vi.fn();
  const onClose = vi.fn();
  const view = (mod: Project) => (
    <ExportBedrockDialog
      source={{
        project: mod,
        target: { id: 'mc-26.3' } as TargetFacts,
        kindOf: () => undefined,
        isPluginKind: () => false,
      }}
      platform={platform}
      onRecord={onRecord}
      onShowElement={onShowElement}
      onClose={onClose}
    />
  );
  const result = render(view(options.project ?? project()));
  return {
    ...result,
    onRecord,
    onShowElement,
    onClose,
    rerenderWith: (mod: Project) => result.rerender(view(mod)),
  };
}

const ready = () => waitFor(() => expect(screen.getByTestId('bedrock-card-counts')).toBeTruthy());

describe('Export for Bedrock', () => {
  it('shows the card and the left-out list from the plan, in plain words', async () => {
    const platform = fakePlatform();
    const { onShowElement } = renderDialog(platform);
    await ready();
    const counts = within(screen.getByTestId('bedrock-card-counts'))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(counts).toEqual([
      '1 block',
      '1 item',
      '3 pictures',
      '1 sound',
      '2 languages of words',
      '1 mob',
    ]);
    expect(screen.getByTestId('bedrock-card-summary').textContent).toBe(
      '1 thing goes to Bedrock as it is, 2 go with changes and 2 are left out.',
    );
    expect(screen.getByTestId('bedrock-version').textContent).toContain(
      'Add-on version 1.0.0, for Bedrock 26.60 or newer.',
    );
    const rows = screen.getAllByTestId('bedrock-left-out-row').map((row) => row.textContent);
    expect(rows).toEqual([
      'First ruby: It does not go to Bedrock.Show',
      'Ruby door: Doors need code on Bedrock.Show',
      'Moss boar, its swim animation: Export to Bedrock does not write it yet.Show',
      'Ruby lamp, its sound: Bedrock’s sound groups are not checked yet.Show',
    ]);
    expect(screen.getByTestId('bedrock-save-as-words').textContent).toBe(
      'One .mcaddon file, which Bedrock opens and imports with both packs.',
    );
    expectPlain(screen.getByTestId('bedrock-dialog'));
    fireEvent.click(screen.getByRole('button', { name: 'Show Ruby door' }));
    expect(onShowElement).toHaveBeenCalledWith(door);
    // The gatherer named nothing but the mod: the first plan has no record and no choices.
    expect(platform.plans[0]).toMatchObject({
      targetId: 'mc-26.3',
      projectName: 'Ruby Mod',
      elements: [],
      output: 'mcaddon',
    });
    expect(platform.plans[0]?.record).toBeUndefined();
    expect(platform.plans[0]?.uuids).toBeUndefined();
  });

  it('sends the layout, the version and New UUIDs from More options', async () => {
    const platform = fakePlatform();
    renderDialog(platform, {
      project: project({ 'msm.bedrock': recordJson({ uuids: UUIDS, version: [1, 0, 4] }) }),
    });
    await ready();
    expect(screen.getByTestId('bedrock-version').textContent).toContain('Add-on version 1.0.5');
    const more = screen.getByTestId('more-options-bedrock-export');
    if (more.getAttribute('aria-expanded') !== 'true') fireEvent.click(more);
    expect(screen.getByTestId('bedrock-uuids').textContent).toContain(UUIDS.behaviour);
    fireEvent.click(screen.getByTestId('bedrock-layout-folders'));
    await waitFor(() => expect(platform.plans.at(-1)?.output).toBe('folders'));
    expect(screen.getByTestId('bedrock-save-as-words').textContent).toContain('Two pack folders');
    const patch = screen.getByTestId('bedrock-version-patch') as HTMLInputElement;
    expect(patch.value).toBe('5');
    fireEvent.change(patch, { target: { value: 'x' } });
    expect(screen.getByTestId('bedrock-version-bad').textContent).toBe(BEDROCK_WORDS.versionUnset);
    expect((screen.getByTestId('bedrock-export') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(patch, { target: { value: '3' } });
    expect(screen.getByTestId('bedrock-version-not-higher').textContent).toContain(
      'the last export was 1.0.4',
    );
    fireEvent.change(screen.getByTestId('bedrock-version-major'), { target: { value: '2' } });
    await waitFor(() => expect(platform.plans.at(-1)?.version).toEqual([2, 0, 3]));
    expect(screen.queryByTestId('bedrock-version-not-higher')).toBeNull();
    fireEvent.click(screen.getByTestId('bedrock-new-uuids'));
    await waitFor(() => expect(platform.plans.at(-1)?.newUuids).toBe(true));
    expect(screen.getByTestId('bedrock-new-uuids-on').textContent).toBe(BEDROCK_WORDS.newUuidsOn);
  });

  it('passes the card’s UUIDs on the first export, writes the record once and bumps it next time', async () => {
    const platform = fakePlatform();
    const records: Json[] = [];
    const { onRecord, rerenderWith } = renderDialog(platform, {
      onRecord: (record) => {
        records.push(record);
      },
    });
    await ready();
    fireEvent.click(screen.getByTestId('bedrock-export'));
    await waitFor(() => expect(screen.getByTestId('bedrock-done')).toBeTruthy());
    expect(platform.builds[0]?.uuids).toEqual(UUIDS);
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(records[0]).toEqual(recordJson({ uuids: UUIDS, version: [1, 0, 0] }));
    expect(screen.getByTestId('bedrock-done').textContent).toContain('Add-on version 1.0.0.');
    expect(screen.getByTestId('bedrock-written').textContent).toContain('Ruby Mod.mcaddon (20 KB)');
    expectPlain(screen.getByTestId('bedrock-done'));
    fireEvent.click(screen.getByTestId('bedrock-show-in-folder'));
    await waitFor(() =>
      expect(platform.showInFolder).toHaveBeenCalledWith({ exportId: 'bedrock-1' }),
    );
    fireEvent.click(screen.getByTestId('bedrock-open-in-minecraft'));
    await waitFor(() =>
      expect(platform.openInMinecraft).toHaveBeenCalledWith({ exportId: 'bedrock-1' }),
    );
    // The host wrote the record: the mod now keeps it, and the card follows.
    rerenderWith(project({ 'msm.bedrock': records[0] as Json }));
    fireEvent.click(screen.getByTestId('bedrock-export-again'));
    await waitFor(() =>
      expect(screen.getByTestId('bedrock-version').textContent).toContain('Add-on version 1.0.1'),
    );
    fireEvent.click(screen.getByTestId('bedrock-export'));
    await waitFor(() => expect(platform.builds).toHaveLength(2));
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(2));
    // Not a first export: the kept record's UUIDs, not the card's, and the version one higher.
    expect(platform.builds[1]?.uuids).toBeUndefined();
    expect(platform.builds[1]?.record).toEqual(records[0]);
    expect(records[1]).toEqual(recordJson({ uuids: UUIDS, version: [1, 0, 1] }));
  });

  it('says nothing when the save dialog is closed, and says a refusal', async () => {
    const platform = fakePlatform();
    platform.buildAnswer = () => ({ ok: false, code: 'cancelled', message: 'Cancelled.' });
    const { onRecord } = renderDialog(platform);
    await ready();
    fireEvent.click(screen.getByTestId('bedrock-export'));
    await waitFor(() => expect(platform.builds).toHaveLength(1));
    await waitFor(() =>
      expect((screen.getByTestId('bedrock-export') as HTMLButtonElement).disabled).toBe(false),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    platform.buildAnswer = () => ({
      ok: false,
      code: 'exists',
      message: 'A folder of that name is already there.',
    });
    fireEvent.click(screen.getByTestId('bedrock-export'));
    await waitFor(() =>
      expect(screen.getByTestId('bedrock-build-failed').textContent).toBe(
        'A folder of that name is already there.',
      ),
    );
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('offers Open in Minecraft only where main can open the add-on', async () => {
    const platform = fakePlatform();
    platform.buildAnswer = (request) => {
      const record = recordFor(request);
      return {
        ok: true,
        exportId: 'bedrock-7',
        output: 'folders',
        written: [{ name: 'Ruby Mod behaviour', bytes: 4000 }],
        report: 'MSM Bedrock report\n',
        plan: fakePlan(record),
        record,
        recordJson: recordJson(record),
        canOpenInMinecraft: false,
        problems: [
          { severity: 'info', code: 'bedrock.icon', message: 'MCSuperMods drew the icon.' },
        ],
      };
    };
    renderDialog(platform);
    await ready();
    fireEvent.click(screen.getByTestId('bedrock-export'));
    await waitFor(() => expect(screen.getByTestId('bedrock-done')).toBeTruthy());
    expect(screen.queryByTestId('bedrock-open-in-minecraft')).toBeNull();
    expect(screen.getByTestId('bedrock-problems').textContent).toBe('MCSuperMods drew the icon.');
  });

  it('shows main’s sentence when the card cannot be worked out', async () => {
    const platform = fakePlatform();
    platform.facts = vi.fn(async () => ({
      ok: false as const,
      code: 'no-facts' as const,
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    }));
    renderDialog(platform);
    await waitFor(() =>
      expect(screen.getByTestId('bedrock-card-failed').textContent).toBe(
        `${BEDROCK_WORDS.failed} This version of Minecraft cannot export for Bedrock yet.`,
      ),
    );
    expect((screen.getByTestId('bedrock-export') as HTMLButtonElement).disabled).toBe(true);
  });

  it('follows the mod, the latest answer winning', async () => {
    const platform = fakePlatform();
    const { rerenderWith } = renderDialog(platform);
    await ready();
    const asked = platform.plans.length;
    await act(async () => {
      rerenderWith({ ...project(), name: 'Ruby Mod 2' });
      rerenderWith({ ...project(), name: 'Ruby Mod 3' });
    });
    await waitFor(() => expect(platform.plans.length).toBe(asked + 1));
    expect(platform.plans.at(-1)?.projectName).toBe('Ruby Mod 3');
  });
});

describe('the card’s words', () => {
  it('counts one and more, and leaves empty parts out', () => {
    const plan = fakePlan({ uuids: UUIDS, version: [1, 0, 0] });
    expect(cardCounts({ ...plan, counts: { ...plan.counts, other: 2 } }).at(-1)?.words).toBe(
      '2 other things',
    );
    expect(
      summaryLine({ ...plan, goes: [ruby, lamp], goesWithChanges: [boar], elements: [] }),
    ).toBe('2 things go to Bedrock as they are, 1 goes with changes and 0 are left out.');
    expect(leftOutRows({ ...plan, leftOut: [], elements: [] })).toEqual([]);
  });

  it('reads a version of three whole numbers only', () => {
    expect(parseVersion(['1', '2', '3'])).toEqual([1, 2, 3]);
    expect(parseVersion(['1', '', '3'])).toBeUndefined();
    expect(parseVersion(['1', '2.5', '3'])).toBeUndefined();
    expect(versionHigher([1, 0, 10], [1, 0, 9])).toBe(true);
    expect(versionHigher([1, 0, 9], [1, 0, 9])).toBe(false);
    expect(versionHigher([0, 9, 9], [1, 0, 0])).toBe(false);
  });
});
