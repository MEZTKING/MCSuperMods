// @vitest-environment happy-dom
/**
 * Convert a world's dialog over a stand-in main (B1146; ADR 0146 D1, A3, A5, A6): a world chosen,
 * the plan's **To** with older versions under More options, **Where**, the panel before
 * **Convert**, the run's steps with the figure as given and **still working**, the report with
 * its groups and its buttons; a refusal in plain words; no closing while a run goes on.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConvertWorldDialog from '../../../src/renderer/src/convertworld/ConvertWorldDialog';
import type {
  ConvertWorldPlan,
  ConvertWorldPlanRequest,
  ConvertWorldPlatform,
  ConvertWorldProgress,
  ConvertWorldReport,
} from '../../../src/shared/convert-world';

afterEach(cleanup);

const PLAN: ConvertWorldPlan = {
  id: 'plan-1',
  source: { id: 'game:prism/New World', name: 'New World', edition: 'java', version: 'Java 26.3' },
  routes: [
    {
      id: 'java:26.4',
      edition: 'java',
      name: 'Java 26.4',
      how: 'game',
      older: false,
      default: false,
      note: 'Minecraft 26.4 makes the biomes again from the seed.',
    },
    {
      id: 'bedrock:1.26.60',
      edition: 'bedrock',
      name: 'Bedrock 1.26.60',
      how: 'converter',
      older: false,
      default: true,
      note: null,
    },
    {
      id: 'java:1.21.4',
      edition: 'java',
      name: 'Java 1.21.4',
      how: 'converter',
      older: true,
      default: false,
      note: null,
    },
  ],
  route: 'bedrock:1.26.60',
  runs: 1,
  upgrade: false,
  where: null,
  resultName: 'New World (Bedrock 1.26.60)',
  players: [],
  needsPlayer: false,
  player: null,
  space: { worldBytes: 50 * 1024 ** 2, neededBytes: 150 * 1024 ** 2, freeBytes: 10 * 1024 ** 3 },
  heap: { megabytes: 2048, mayBeTooLarge: true },
  mapping: [],
  willNotComeAlong: [
    { key: 'maps', text: 'Maps keep their picture but not their zoom.', count: 2 },
    {
      key: 'entities',
      text: 'Mobs and other entities are not carried: 324 in this world.',
      count: 324,
    },
  ],
  notes: [],
  eulaNeeded: false,
  downloadsConverter: true,
  problems: [{ code: 'no-where', message: 'Choose where the new world goes.' }],
  canStart: false,
};

const DONE: ConvertWorldReport = {
  state: 'done',
  result: { name: 'New World (Bedrock 1.26.60)', path: '/b/New World', kind: 'folder' },
  text: 'report',
  backup: '/backups/New World.zip',
  summary: {
    from: 'Java 26.3',
    to: 'Bedrock 1.26.60',
    backup: '/backups/New World.zip',
    method: 'Every chunk of both worlds was counted.',
    dimensions: [
      {
        dimension: 'minecraft:overworld',
        name: 'The Overworld',
        counts: [{ label: 'Chunks', source: 729, result: 729 }],
      },
    ],
    world: [{ label: 'Players', source: 1, result: 1 }],
    sameBlock: [{ text: 'Grass Block becomes Grass', count: 1200 }],
    becameAnother: [{ text: 'Ruby Block becomes Stone', count: 40 }],
    biomes: [],
    leftOut: [{ text: 'Zombie', count: 4 }],
    notes: ['Redstone may behave a little differently in Bedrock.'],
  },
};

function stand() {
  let listener: ((progress: ConvertWorldProgress) => void) | null = null;
  let report: ConvertWorldReport = { state: 'running', progress: null };
  const plans: ConvertWorldPlanRequest[] = [];
  const platform: ConvertWorldPlatform = {
    listSources: vi.fn(async () => ({
      sources: [
        {
          id: 'game:prism/New World',
          name: 'New World',
          edition: 'java' as const,
          kind: 'game' as const,
          place: 'Prism Launcher',
          version: '26.3',
          lastPlayed: null,
        },
      ],
      destinations: [
        { id: 'bedrock:0', kind: 'bedrock' as const, edition: 'bedrock' as const, name: 'Bedrock' },
        { id: 'saves:prism', kind: 'saves' as const, edition: 'java' as const, name: 'Prism' },
      ],
      converter: {
        name: 'Chunker',
        tag: '1.21.0',
        licence: 'MIT',
        copyright: 'Copyright (c) 2024 Hive Games',
        downloaded: false,
      },
      chosen: null,
      chosenProblem: null,
    })),
    plan: vi.fn(async (request: ConvertWorldPlanRequest) => {
      plans.push(request);
      if (request.where?.kind === 'destination') {
        return {
          ok: true as const,
          plan: {
            ...PLAN,
            where: {
              destination: request.where.destination,
              kind: 'bedrock' as const,
              name: 'Bedrock',
              path: '/b',
            },
            problems: [],
            canStart: true,
          },
        };
      }
      return { ok: true as const, plan: PLAN };
    }),
    start: vi.fn(async () => ({ ok: true as const, run: 'run-1' })),
    progress: vi.fn(async () => null),
    cancel: vi.fn(async () => ({ ok: true })),
    report: vi.fn(async () => report),
    openResult: vi.fn(async () => ({ ok: true })),
    onProgress: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  const send = (progress: Partial<ConvertWorldProgress>) =>
    listener?.({
      id: 'run-1',
      step: 'converting',
      message: 'Converting',
      percent: null,
      run: 1,
      elapsedMs: 1000,
      quietMs: 0,
      beat: 0,
      ...progress,
    });
  const finish = (next: ConvertWorldReport) => {
    report = next;
  };
  return { platform, plans, send, finish };
}

describe('Convert a world', () => {
  it('plans, says what will not come along, runs with its steps and shows the report', async () => {
    const user = userEvent.setup();
    const { platform, plans, send, finish } = stand();
    const onClose = vi.fn();
    render(
      <ConvertWorldDialog
        platform={platform}
        targetId={null}
        namespaces={[{ name: 'elm', elements: [{ id: 'elm:ruby_block', kind: 'msm:block' }] }]}
        onClose={onClose}
      />,
    );
    await waitFor(() => expect(screen.getByText('New World (26.3)')).toBeTruthy());
    expect(screen.getByTestId('convert-world-converter').textContent).toContain(
      'Copyright (c) 2024 Hive Games',
    );
    await user.selectOptions(screen.getByTestId('convert-world-from'), 'game:prism/New World');
    await waitFor(() => expect(screen.getByTestId('convert-world-to')).toBeTruthy());
    expect(plans[0]).toEqual({
      source: 'game:prism/New World',
      projectBlocks: [{ id: 'elm:ruby_block', look: null }],
    });

    // Bedrock first for a Java world; the older version waits under More options.
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((radio) => radio.dataset.testid)).toEqual([
      'convert-world-to-bedrock:1.26.60',
      'convert-world-to-java:26.4',
    ]);
    expect(radios[0]?.checked).toBe(true);
    expect(screen.getByText('Minecraft 26.4 makes the biomes again from the seed.')).toBeTruthy();

    // The panel before Convert, mobs first; the memory sentence; Convert waits for Where.
    const panel = screen.getByTestId('convert-world-panel');
    expect(panel.querySelectorAll('li')[0]?.textContent).toContain('324');
    expect(screen.getByTestId('convert-world-too-large').textContent).toContain(
      'This world may be too large to convert on this computer',
    );
    expect((screen.getByTestId('convert-world-start') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('convert-world-problems').textContent).toContain(
      'Choose where the new world goes.',
    );

    // Where: only Bedrock's places, a folder and a .mcworld file for a Bedrock result.
    const where = screen.getByTestId('convert-world-where') as HTMLSelectElement;
    expect([...where.options].map((option) => option.value)).toEqual([
      '',
      'bedrock:0',
      'choose-folder',
      'choose-mcworld',
    ]);
    await user.selectOptions(where, 'bedrock:0');
    await waitFor(() =>
      expect((screen.getByTestId('convert-world-start') as HTMLButtonElement).disabled).toBe(false),
    );
    expect(plans[1]?.where).toEqual({ kind: 'destination', destination: 'bedrock:0' });
    expect(plans[1]?.route).toBe('bedrock:1.26.60');

    await user.click(screen.getByTestId('convert-world-start'));
    await waitFor(() => expect(screen.getByTestId('convert-world-progress')).toBeTruthy());
    send({ step: 'copying', message: 'Copying the world', beat: 1 });
    send({ step: 'converting', message: 'Converting', percent: 62.31, beat: 2 });
    await waitFor(() => expect(screen.getByText(/62\.31%/)).toBeTruthy());
    expect(screen.getByText('Copied the world', { exact: false })).toBeTruthy();
    expect(screen.getByTestId('convert-world-still-working').textContent).toBe('Still working...');
    expect(screen.getByTestId('convert-world-progress').textContent).not.toMatch(/left/i);
    send({ step: 'packing', message: 'Packing the Bedrock world', beat: 3 });
    await waitFor(() => expect(screen.getByText(/several minutes/)).toBeTruthy());

    // No closing while it runs: Escape does nothing.
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    finish(DONE);
    send({ step: 'done', message: 'Done', beat: 4 });
    await waitFor(() => expect(screen.getByTestId('convert-world-report')).toBeTruthy());
    expect(screen.getByTestId('convert-world-report-sameBlock').textContent).toContain(
      'Grass Block becomes Grass: 1,200',
    );
    expect(screen.getByTestId('convert-world-report-becameAnother').textContent).toContain('40');
    expect(screen.getByTestId('convert-world-report-leftOut').textContent).toContain('Zombie: 4');
    expect(screen.getByText('The Overworld')).toBeTruthy();
    await user.click(screen.getByTestId('convert-world-open-folder'));
    await user.click(screen.getByTestId('convert-world-open-report'));
    expect(platform.openResult).toHaveBeenCalledWith({ run: 'run-1', what: 'folder' });
    expect(platform.openResult).toHaveBeenCalledWith({ run: 'run-1', what: 'report' });
    await user.click(screen.getByTestId('convert-world-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('says a refusal in plain words, and a failed run’s last lines under More options', async () => {
    const user = userEvent.setup();
    const { platform, send, finish } = stand();
    platform.plan = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        code: 'world-open',
        message: 'Minecraft has this world open. Close it in the game, then try again.',
      })
      .mockResolvedValue({
        ok: true,
        plan: {
          ...PLAN,
          where: { destination: 'bedrock:0', kind: 'bedrock', name: 'Bedrock', path: '/b' },
          problems: [],
          canStart: true,
        },
      });
    render(<ConvertWorldDialog platform={platform} targetId={null} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('New World (26.3)')).toBeTruthy());
    await user.selectOptions(screen.getByTestId('convert-world-from'), 'game:prism/New World');
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('open in the game'),
    );
    expect(screen.queryByTestId('convert-world-panel')).toBeNull();

    await user.selectOptions(screen.getByTestId('convert-world-from'), '');
    await user.selectOptions(screen.getByTestId('convert-world-from'), 'game:prism/New World');
    await waitFor(() =>
      expect((screen.getByTestId('convert-world-start') as HTMLButtonElement).disabled).toBe(false),
    );
    await user.click(screen.getByTestId('convert-world-start'));
    finish({
      state: 'failed',
      code: 'failed',
      message: 'The converter ran out of memory.',
      lastLines: ['java.lang.OutOfMemoryError: Java heap space'],
    });
    send({ step: 'failed', message: 'The conversion did not finish' });
    await waitFor(() => expect(screen.getByTestId('convert-world-report')).toBeTruthy());
    expect(screen.getByText(/ran out of memory/)).toBeTruthy();
    expect(screen.getByText(/no half-made world/)).toBeTruthy();
    await user.click(screen.getByTestId('more-options-convert-world-last-lines'));
    expect(screen.getByText(/OutOfMemoryError/)).toBeTruthy();
  });
});
