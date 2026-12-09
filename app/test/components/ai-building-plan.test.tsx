// @vitest-environment happy-dom
/**
 * A photo run in the AI helper's panel (B1124; ADR 0145 D6 part 2, A12): **Read my photos**
 * starts a run marked as a photo run, with the request as a context block the transcript names
 * in plain words; the helper's `propose_building_plan` becomes the card **A building from your
 * photos** above the tray, in plain words, with **Open in the plan editor**; nothing touches the
 * project; any other run does not know the tool.
 */
import {
  BUILDING_PLAN_REQUEST_LABELS,
  BUILDING_PLAN_TOOL_ANSWER,
  BUILDING_PLAN_TOOL_NAME,
  buildingPlanRequest,
  DEFAULT_AI_SETTINGS,
} from '@msm/ai';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPanel } from '../../src/renderer/src/components/ai/AiPanel';
import { AiController, useAiPanelStore } from '../../src/renderer/src/components/ai/ai-controller';
import type { AiPicture } from '../../src/renderer/src/components/ai/ai-pictures';
import {
  BUILDING_PLAN_CARD_WORDS,
  buildingPlanLines,
  setBuildingPlanEditor,
  useBuildingPlanStore,
} from '../../src/renderer/src/components/ai/building-plan-card';
import { startPhotoRun } from '../../src/renderer/src/components/ai/photo-run';
import { useAiStore } from '../../src/renderer/src/store/ai-store';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import type { AppSettingsView } from '../../src/shared/platform';
import { aiSession, type FakeAi, fakeAi } from './ai-fixtures';

const PHOTO: AiPicture = {
  mediaType: 'image/png',
  data: 'iVBORw0KGgo=',
  url: 'data:image/png;base64,iVBORw0KGgo=',
  name: 'cottage.png',
};

/** The B1114 spike's scripted plan, as main's checker hands it on. */
const INPUT = {
  plan: {
    version: 1,
    name: 'Gabled cottage',
    masses: [
      {
        footprint: { shape: 'rectangle', width: 9, depth: 6 },
        floors: 1,
        floorHeight: 4,
        walls: { colour: '#e8e4da' },
        roof: { shape: 'gable', pitch: 50, overhang: 1, material: { colour: '#3a3d42' } },
        windows: [{ sides: ['front', 'back'], count: 2 }],
        doors: [{ side: 'front' }],
      },
    ],
  },
  note: 'I counted one floor; the roof pitch is a guess.',
};

const settingsView = (): AppSettingsView => ({
  minecraftDir: null,
  updates: { autoCheck: true },
  detectedMinecraftDir: null,
  ai: DEFAULT_AI_SETTINGS,
});

async function setup(): Promise<{ ai: FakeAi; controller: AiController; root: string }> {
  const { session } = await aiSession();
  const ai = fakeAi();
  let next = 0;
  const controller = new AiController({
    session,
    ai,
    loadSettings: async () => settingsView(),
    newId: () => `id-${++next}`,
  });
  controller.attach();
  render(<AiPanel controller={controller} onOpenSettings={() => {}} />);
  await screen.findByTestId('ai-input');
  const root = controller.root;
  if (root === null) throw new Error('no project');
  return { ai, controller, root };
}

async function proposePlan(ai: FakeAi, runId: string, input: unknown = INPUT): Promise<void> {
  await ai.emit(runId, {
    type: 'tool_request',
    request: { requestId: 'r1', toolUseId: 'toolu_1', name: BUILDING_PLAN_TOOL_NAME, input },
  });
  await ai.waitForResults(1);
  await act(async () => {});
}

beforeEach(() => {
  globalThis.localStorage.clear();
  useAiStore.setState({ conversations: {} });
  useAiPanelStore.setState({
    keyStatus: null,
    settings: null,
    models: {},
    drafts: {},
    applying: false,
    focusRequest: 0,
    planCard: null,
  });
  useBuildingPlanStore.setState({ plans: {}, editor: null });
  useUiStore.setState({ snapshot: null, rightDock: 'problems' });
});

afterEach(cleanup);

describe('Read my photos', () => {
  it('starts a photo run: the photos, the request as a named context block, the user’s words', async () => {
    const s = await setup();
    let runId: string | null = null;
    await act(async () => {
      runId = await startPhotoRun(s.controller, [PHOTO], ' About 9 metres wide. ');
    });
    expect(runId).not.toBeNull();
    const start = s.ai.starts[0];
    expect(start?.photoRun).toBe(true);
    expect(start?.mode).toBe('chat');
    expect(start?.text).toBe('About 9 metres wide.');
    expect(start?.images).toEqual([{ mediaType: 'image/png', data: PHOTO.data }]);
    // The project's own block first, then the request, word for word.
    expect(start?.contextBlocks).toHaveLength(2);
    expect(start?.contextBlocks[1]).toBe(buildingPlanRequest());
    // The transcript says what went with the message in plain words, not the request itself.
    expect(screen.getByTestId('ai-message-0-context-0-label').textContent).toBe(
      BUILDING_PLAN_CARD_WORDS.sent,
    );
    expect(screen.queryByText(/propose_building_plan/)).toBeNull();
  });

  it('says "Read my photos." for the user who typed nothing, and needs a photo', async () => {
    const s = await setup();
    expect(await startPhotoRun(s.controller, [])).toBeNull();
    expect(s.ai.starts).toHaveLength(0);
    await act(async () => {
      await startPhotoRun(s.controller, [PHOTO]);
    });
    expect(s.ai.starts[0]?.text).toBe(BUILDING_PLAN_CARD_WORDS.ask);
  });

  it('turns the helper’s plan into the card, in plain words, and changes nothing in the mod', async () => {
    const s = await setup();
    let runId = '';
    await act(async () => {
      runId = (await startPhotoRun(s.controller, [PHOTO])) ?? '';
    });
    expect(screen.queryByTestId('ai-building-plan')).toBeNull();
    await proposePlan(s.ai, runId);

    const result = s.ai.results[0]?.result;
    expect(result?.isError).toBe(false);
    expect(JSON.parse(result?.content ?? 'null')).toEqual({
      proposed: true,
      message: BUILDING_PLAN_TOOL_ANSWER,
    });

    const card = await screen.findByTestId('ai-building-plan');
    expect(card.textContent).toContain(BUILDING_PLAN_REQUEST_LABELS.card);
    expect(
      [...screen.getByTestId('ai-building-plan-lines').children].map((line) => line.textContent),
    ).toEqual(['Gabled cottage, 1 part.', '9 by 6 blocks, 1 floor, a gable roof.']);
    expect(screen.getByTestId('ai-building-plan-note').textContent).toBe(
      `${BUILDING_PLAN_CARD_WORDS.noteLabel} ${INPUT.note}`,
    );
    // No ids, field names or JSON on the card.
    expect(card.textContent).not.toMatch(/masses|footprint|floorHeight|#e8e4da|[{}]/);
    // Nothing was proposed for the mod: no tray, no pending change.
    expect(screen.queryByTestId('ai-tray')).toBeNull();
    expect(s.controller.conversation()?.changeset.items).toHaveLength(0);
    expect(useBuildingPlanStore.getState().plans[s.root]).toEqual(INPUT);
  });

  it('opens the plan in the plan editor once there is one, and puts it away', async () => {
    const s = await setup();
    const user = userEvent.setup();
    let runId = '';
    await act(async () => {
      runId = (await startPhotoRun(s.controller, [PHOTO])) ?? '';
    });
    await proposePlan(s.ai, runId);
    const open = (await screen.findByTestId('ai-building-plan-open')) as HTMLButtonElement;
    expect(open.textContent).toBe(BUILDING_PLAN_REQUEST_LABELS.open);
    expect(open.disabled).toBe(true);

    const editor = vi.fn();
    act(() => setBuildingPlanEditor(editor));
    await waitFor(() => expect(open.disabled).toBe(false));
    await user.click(open);
    expect(editor).toHaveBeenCalledExactlyOnceWith(INPUT, s.root);

    await user.click(screen.getByTestId('ai-building-plan-discard'));
    expect(screen.queryByTestId('ai-building-plan')).toBeNull();
    expect(useBuildingPlanStore.getState().plans[s.root]).toBeUndefined();
  });
});

describe('any other run', () => {
  it('is not a photo run and does not know the tool', async () => {
    const s = await setup();
    let runId = '';
    await act(async () => {
      runId = (await s.controller.send('Make a house from this picture', [], [PHOTO])) ?? '';
    });
    expect(s.ai.starts[0]).not.toHaveProperty('photoRun');
    await proposePlan(s.ai, runId);
    const result = s.ai.results[0]?.result;
    expect(result?.isError).toBe(true);
    expect(JSON.parse(result?.content ?? 'null').error.code).toBe('unknown_tool');
    expect(screen.queryByTestId('ai-building-plan')).toBeNull();
    expect(useBuildingPlanStore.getState().plans).toEqual({});
  });
});

describe('buildingPlanLines', () => {
  it('says each part in plain words', () => {
    expect(
      buildingPlanLines({
        name: 'Church',
        masses: [
          {
            name: 'nave',
            footprint: { shape: 'rectangle', width: 9, depth: 20 },
            floors: 1,
            roof: { shape: 'gable' },
          },
          {
            name: 'tower',
            footprint: { shape: 'circle', diameter: 7 },
            floors: 4,
            roof: { shape: 'spire' },
          },
          { footprint: { shape: 'polygon', corners: [] }, floors: 2, roof: { shape: 'dome' } },
        ],
      }),
    ).toEqual([
      'Church, 3 parts.',
      'Nave: 9 by 20 blocks, 1 floor, a gable roof.',
      'Tower: round, 7 blocks across, 4 floors, a spire.',
      '2 floors, a dome.',
    ]);
  });

  it('never throws on a plan it cannot read', () => {
    expect(buildingPlanLines(undefined)).toEqual(['A plan, 0 parts.']);
    expect(buildingPlanLines({ name: ' ', masses: [null, 3, {}] })).toEqual(['A plan, 1 part.']);
  });
});
