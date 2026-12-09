// @vitest-environment happy-dom
/**
 * From photos over a stand-in main and a stand-in AI helper (B1127; ADR 0145 D6, A12): the plain
 * house built and drawn, a field followed, Next handing the copy on, a plan's file opened, the
 * helper's plan opened as it arrives and from the AI card, and Read my photos with and without
 * a key.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiController } from '../../../src/renderer/src/components/ai/ai-controller';
import { useBuildingPlanStore } from '../../../src/renderer/src/components/ai/building-plan-card';
import { CopyClient } from '../../../src/renderer/src/copybuilding/client';
import FromPhotos, { PHOTO_WORDS } from '../../../src/renderer/src/copybuilding/photos/FromPhotos';
import { linkPhotoHelper } from '../../../src/renderer/src/copybuilding/photos/helper-link';
import { plainHouse, planFile } from '../../../src/renderer/src/copybuilding/plan/plan-model';
import type {
  CopyBuildingBuildPlanRequest,
  CopyBuildingCopyInfo,
  CopyBuildingPlatform,
} from '../../../src/shared/copy-building';

const { startPhotoRun } = vi.hoisted(() => ({
  startPhotoRun: vi.fn(async (..._args: unknown[]) => 'run-1' as string | null),
}));
vi.mock('../../../src/renderer/src/components/ai/photo-run', () => ({ startPhotoRun }));
vi.mock('../../../src/renderer/src/components/ai/ai-pictures', async (original) => ({
  ...(await original<object>()),
  readPictures: vi.fn(async (files: File[]) => ({
    pictures: files.map((file) => ({
      mediaType: 'image/png',
      data: 'AAAA',
      url: `data:image/png;base64,${file.name}`,
      name: file.name,
    })),
    errors: [],
  })),
}));

afterEach(() => {
  cleanup();
  linkPhotoHelper(null);
  useBuildingPlanStore.setState({ plans: {}, editor: null });
  startPhotoRun.mockClear();
});

const COPY: CopyBuildingCopyInfo = {
  id: 'plan-1',
  name: 'House',
  source: { type: 'plan', plan: {} },
  size: [11, 13, 9],
  origin: [5, 0, 4],
  stats: {
    size: [11, 13, 9],
    blocks: 400,
    pieces: 1,
    states: 5,
    blockEntities: 0,
    entities: 0,
    byBlock: [],
  },
  replaced: [],
  droppedBlockEntities: 0,
  dataVersion: 4440,
  problems: [],
};

function stand() {
  const plans: CopyBuildingBuildPlanRequest[] = [];
  const platform = {
    buildPlan: vi.fn(async (request: CopyBuildingBuildPlanRequest) => {
      plans.push(request);
      return { ok: true as const, copy: { ...COPY, id: `plan-${plans.length}` } };
    }),
    mesh: vi.fn(async () => ({
      ok: true as const,
      size: COPY.size,
      pieces: [
        {
          index: 0,
          offset: [0, 0, 0] as [number, number, number],
          size: COPY.size,
          quads: 1,
          positions: new Int16Array(12),
          colours: new Uint8Array(16),
        },
      ],
      next: null,
      total: { pieces: 1, quads: 1, blocks: 400 },
      coloured: true,
    })),
    cancel: vi.fn(async () => {}),
  };
  const client = new CopyClient(platform as unknown as CopyBuildingPlatform, 'mc-26.3');
  return { client, plans, platform };
}

const lastPlan = (plans: CopyBuildingBuildPlanRequest[]) =>
  plans.at(-1)?.plan as ReturnType<typeof plainHouse>;

function helper(set: boolean) {
  return {
    root: '/mods/demo',
    available: true,
    refreshKey: vi.fn(async () => ({ set, tail: null, encryptionAvailable: true })),
  } as unknown as AiController;
}

describe('From photos', () => {
  it('builds the plain house, follows a field and hands the copy on', async () => {
    const user = userEvent.setup();
    const { client, plans } = stand();
    const onCopy = vi.fn();
    render(<FromPhotos client={client} onCopy={onCopy} />);
    await waitFor(() => expect(plans).toHaveLength(1));
    expect(lastPlan(plans)).toEqual(plainHouse());
    const floors = screen.getByTestId('copy-building-plan-0-floors');
    await user.clear(floors);
    await user.type(floors, '3');
    await waitFor(() => expect(lastPlan(plans).masses[0]?.floors).toBe(3));
    await user.click(screen.getByTestId('copy-building-plan-add-part'));
    await waitFor(() => expect(lastPlan(plans).masses).toHaveLength(2));
    const next = screen.getByTestId('copy-building-plan-next');
    await waitFor(() => expect(next).toHaveProperty('disabled', false));
    await user.click(next);
    expect(onCopy).toHaveBeenCalledWith({
      copy: expect.objectContaining({ id: `plan-${plans.length}` }),
    });
  });

  it('opens a plan’s file (Make it again)', async () => {
    const { client, plans } = stand();
    const plan = { ...plainHouse(), name: 'Mill' };
    render(<FromPhotos client={client} onCopy={() => {}} file={planFile(plan)} />);
    await waitFor(() => expect(lastPlan(plans)?.name).toBe('Mill'));
    expect(screen.getByTestId('copy-building-plan-name')).toHaveProperty('value', 'Mill');
  });

  it('opens the helper’s plan as it arrives and from the AI card, while the step is shown', async () => {
    linkPhotoHelper(helper(true));
    const { client, plans } = stand();
    const view = render(<FromPhotos client={client} onCopy={() => {}} />);
    expect(useBuildingPlanStore.getState().editor).not.toBeNull();
    const tower = { ...plainHouse(), name: 'Tower' };
    act(() => {
      useBuildingPlanStore.setState({
        plans: { '/mods/demo': { plan: tower, note: 'The roof was hard to see.' } },
      });
    });
    await waitFor(() => expect(lastPlan(plans)?.name).toBe('Tower'));
    expect(screen.getByText('The helper says: The roof was hard to see.')).toBeTruthy();
    act(() => {
      useBuildingPlanStore
        .getState()
        .editor?.({ plan: { ...tower, name: 'Barn' }, note: '' }, '/mods/demo');
    });
    await waitFor(() => expect(lastPlan(plans)?.name).toBe('Barn'));
    view.unmount();
    expect(useBuildingPlanStore.getState().editor).toBeNull();
  });

  it('reads the photos with a key, and says what it needs without one', async () => {
    const user = userEvent.setup();
    const { client } = stand();
    render(<FromPhotos client={client} onCopy={() => {}} />);
    await user.click(screen.getByTestId('copy-building-read-photos'));
    expect(screen.getByTestId('copy-building-photos-line').textContent).toBe(PHOTO_WORDS.noPhoto);
    await user.upload(screen.getByTestId('copy-building-photo-input'), [
      new File(['a'], 'front.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'side.jpg', { type: 'image/jpeg' }),
    ]);
    await waitFor(() => expect(screen.getAllByTestId('copy-building-photo')).toHaveLength(2));
    await user.click(screen.getByTestId('copy-building-read-photos'));
    expect(screen.getByTestId('copy-building-photos-line').textContent).toBe(PHOTO_WORDS.noHelper);
    linkPhotoHelper(helper(false));
    await user.click(screen.getByTestId('copy-building-read-photos'));
    await waitFor(() =>
      expect(screen.getByTestId('copy-building-photos-line').textContent).toBe(PHOTO_WORDS.noKey),
    );
    expect(startPhotoRun).not.toHaveBeenCalled();
    const keyed = helper(true);
    linkPhotoHelper(keyed);
    await user.type(
      screen.getByPlaceholderText('about 12 metres wide, three floors'),
      'about 9 metres',
    );
    await user.click(screen.getByTestId('copy-building-read-photos'));
    await waitFor(() =>
      expect(screen.getByTestId('copy-building-photos-line').textContent).toBe(PHOTO_WORDS.reading),
    );
    expect(startPhotoRun).toHaveBeenCalledWith(
      keyed,
      [
        expect.objectContaining({ name: 'front.jpg' }),
        expect.objectContaining({ name: 'side.jpg' }),
      ],
      'about 9 metres',
    );
  });
});
