// @vitest-environment happy-dom
import type { ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets, defaultTargetId, targetById, targetFacts } from '@msm/targets';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NewProjectDialog,
  type NewProjectRequest,
} from '../../src/renderer/src/components/NewProjectDialog';
import { notYetLines } from '../../src/renderer/src/components/wizard/wizard-model';
import { snapshotFixture } from '../helpers/target-with';
import { fakeStarter } from './library-fixtures';

afterEach(cleanup);

/** The built-in target with its hooks, as the version picker looks it up. */
const full = (id: string) => targetById(id)?.target;

const builtIn: TargetFacts[] = builtInTargets.map(
  (bundle) => targetFacts(bundle.target.id) as TargetFacts,
);
// No built-in target is a test version since 26.4's release: a fixture one, newest first.
const snapshot = snapshotFixture(builtIn[0] as TargetFacts);
const facts: TargetFacts[] = [snapshot, ...builtIn];
const ore = libraryStarters.find((starter) => starter.id === 'custom_ore') as ProjectStarter;
const mob = libraryStarters.find((starter) => starter.id === 'custom_mob') as ProjectStarter;

function renderDialog(starters: readonly ProjectStarter[]) {
  const onCreate = vi.fn<(request: NewProjectRequest) => void>();
  const onCancel = vi.fn();
  render(
    <NewProjectDialog
      starters={starters}
      targets={facts}
      defaultTargetId={defaultTargetId}
      onCreate={onCreate}
      onCancel={onCancel}
    />,
  );
  return { onCreate, onCancel, user: userEvent.setup() };
}

describe('NewProjectDialog with targets and wizards', () => {
  it('creates a starter without parameters in one step, with the target select on that step', async () => {
    const { onCreate, user } = renderDialog([fakeStarter, ore]);
    await user.click(screen.getByTestId('starter-test_starter'));
    expect(screen.getByTestId('wizard-step-1')).toBeTruthy();
    expect(screen.queryByTestId('wizard-next')).toBeNull();
    const select = screen.getByTestId('new-project-target') as HTMLSelectElement;
    expect(select.value).toBe(defaultTargetId);
    // A new mod starts on the default and the picker says what it does not have yet (ADR 0149 D5).
    const start = facts.find((target) => target.id === defaultTargetId) as TargetFacts;
    expect(
      [...screen.getByTestId('new-project-target-not-yet').querySelectorAll('li')].map(
        (line) => line.textContent,
      ),
    ).toEqual(notYetLines(start, full));
    // One line a thing the default lacks: since B1342 it has the Java project (its facts say the rest).
    expect(notYetLines(start, full)).toHaveLength(
      (start.paper === undefined ? 1 : 0) + (start.geckolib === undefined ? 1 : 0),
    );
    expect(notYetLines(start, full)).not.toContain(
      'Export as a Java project: not yet for this version',
    );
    await user.selectOptions(select, snapshot.id);
    expect(screen.getByTestId('new-project-target-snapshot').textContent).toBe('snapshot');
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      starterId: 'test_starter',
      folder: null,
      targetId: snapshot.id,
      values: {},
    });
  });

  it('runs the wizard of a starter with parameters and passes its values and target', async () => {
    const { onCreate, user } = renderDialog([fakeStarter, ore]);
    expect(screen.getByTestId('starter-custom_ore-wizard').textContent).toBe(
      'Asks a few questions',
    );
    await user.click(screen.getByTestId('starter-custom_ore'));
    expect(screen.queryByTestId('new-project-target')).toBeNull();
    expect(screen.getByTestId('wizard-progress').textContent).toBe('Step 1 of 5');
    await user.click(screen.getByTestId('wizard-next'));
    expect(screen.getByTestId('wizard-step-2')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Custom ore: Ore' })).toBeTruthy();
    const name = screen.getByTestId('param-ore_name');
    await user.clear(name);
    await user.type(name, 'Amber');
    await user.selectOptions(screen.getByTestId('param-tool_tier'), 'diamond');
    await user.click(screen.getByTestId('param-make_block'));
    await user.click(screen.getByTestId('wizard-next'));
    expect(screen.getByRole('heading', { name: 'Custom ore: Drops' })).toBeTruthy();
    const most = screen.getByTestId('param-drop_max');
    await user.clear(most);
    await user.type(most, '9');
    await user.click(screen.getByTestId('wizard-next'));
    expect(screen.getByTestId('wizard-step-4')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Custom ore: World' })).toBeTruthy();
    // Generation is on by default; keep it and change the veins per chunk.
    expect((screen.getByTestId('param-generate') as HTMLInputElement).checked).toBe(true);
    const veins = screen.getByTestId('param-veins_per_chunk');
    await user.clear(veins);
    await user.type(veins, '10');
    await user.click(screen.getByTestId('wizard-next'));
    expect(screen.getByTestId('wizard-step-5')).toBeTruthy();
    expect((screen.getByTestId('new-project-target') as HTMLSelectElement).value).toBe(
      defaultTargetId,
    );
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      starterId: 'custom_ore',
      folder: null,
      targetId: defaultTargetId,
      values: {
        ore_name: 'Amber',
        colour: '#c41c34',
        tool_tier: 'diamond',
        make_block: false,
        drop_min: 1,
        drop_max: 9,
        generate: true,
        vein_preset: 'own',
        vein_size: 6,
        veins_per_chunk: 10,
        min_y: -64,
        max_y: 32,
      },
    });
  });

  it('keeps the wizard values when going back to the starter list and returning', async () => {
    const { user } = renderDialog([fakeStarter, ore]);
    await user.click(screen.getByTestId('starter-custom_ore'));
    await user.click(screen.getByTestId('wizard-next'));
    await user.clear(screen.getByTestId('param-ore_name'));
    await user.type(screen.getByTestId('param-ore_name'), 'Jade');
    await user.click(screen.getByTestId('wizard-back'));
    expect(screen.getByTestId('wizard-step-1')).toBeTruthy();
    expect((screen.getByTestId('starter-custom_ore') as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByTestId('wizard-next'));
    expect((screen.getByTestId('param-ore_name') as HTMLInputElement).value).toBe('Jade');
  });

  it('offers only the targets a starter supports', async () => {
    const { onCreate, user } = renderDialog([mob]);
    await user.click(screen.getByTestId('starter-custom_mob'));
    // Starter list, Mob, Behaviour, Spawning and Variants steps.
    for (let step = 0; step < 5; step += 1) await user.click(screen.getByTestId('wizard-next'));
    const options = [...(screen.getByTestId('new-project-target') as HTMLSelectElement).options];
    const supported = facts.filter((target) => mob.supports?.(target) ?? true);
    expect(options.map((option) => option.value)).toEqual(supported.map((target) => target.id));
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].values).toMatchObject({
      mob_name: 'Ruby Golem',
      behaviour: 'neutral',
    });
  });

  it('falls back to onSubmit with the chosen starter when the host passes no onCreate', async () => {
    const onSubmit = vi.fn();
    render(<NewProjectDialog starters={[ore]} onSubmit={onSubmit} onCancel={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('starter-custom_ore'));
    // Starter list, Ore, Drops and World steps.
    for (let step = 0; step < 4; step += 1) await user.click(screen.getByTestId('wizard-next'));
    expect(screen.getByTestId('wizard-step-5')).toBeTruthy();
    // Without targets there is no select on the last step.
    expect(screen.queryByTestId('new-project-target')).toBeNull();
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(ore);
  });

  it('loads an older version when it is chosen, then says what it leaves out (ADR 0158 A2, D9)', async () => {
    const current = builtIn.filter((target) => target.support !== 'older');
    const start = current.find((target) => target.id === defaultTargetId) as TargetFacts;
    const older = {
      ...start,
      id: 'mc-1.90.1',
      mcVersion: '1.90.1',
      support: 'older',
      fabric: undefined,
    } as unknown as TargetFacts;
    let answer: (facts: TargetFacts | undefined) => void = () => undefined;
    const loadTarget = vi.fn(
      () =>
        new Promise<TargetFacts | undefined>((resolve) => {
          answer = resolve;
        }),
    );
    const onCreate = vi.fn<(request: NewProjectRequest) => void>();
    render(
      <NewProjectDialog
        starters={[fakeStarter]}
        targets={current}
        choices={[
          ...current,
          { id: older.id, mcVersion: '1.90.1', channel: 'release', support: 'older' },
        ]}
        loadTarget={loadTarget}
        defaultTargetId={defaultTargetId}
        onCreate={onCreate}
        onCancel={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('starter-test_starter'));
    const select = screen.getByTestId('new-project-target') as HTMLSelectElement;
    // Listed last, by its identity, before anything loads.
    expect([...select.options].at(-1)?.textContent).toBe('Minecraft 1.90.1 (older version)');
    expect(loadTarget).not.toHaveBeenCalled();
    await user.selectOptions(select, older.id);
    expect(loadTarget).toHaveBeenCalledExactlyOnceWith(older.id);
    expect(screen.getByTestId('new-project-target-note').textContent).toBe(
      'Loading Minecraft 1.90.1 (older version)…',
    );
    expect((screen.getByTestId('new-project-dialog-submit') as HTMLButtonElement).disabled).toBe(
      true,
    );
    answer(older);
    await screen.findByText('Fabric mods: not on this older version');
    expect(screen.queryByTestId('new-project-target-note')).toBeNull();
    expect(
      [...screen.getByTestId('new-project-target-not-yet').querySelectorAll('li')].map(
        (line) => line.textContent,
      ),
    ).toEqual(notYetLines(older));
    await user.click(screen.getByTestId('new-project-dialog-submit'));
    expect(onCreate.mock.calls[0]?.[0].targetId).toBe(older.id);
  });

  it('says in words when an older version cannot be loaded, and keeps the version before', async () => {
    const current = builtIn.filter((target) => target.support !== 'older');
    const loadTarget = vi.fn(() => Promise.reject(new Error('the file is missing')));
    render(
      <NewProjectDialog
        starters={[fakeStarter]}
        targets={current}
        choices={[{ id: 'mc-1.90.1', mcVersion: '1.90.1', channel: 'release', support: 'older' }]}
        loadTarget={loadTarget}
        defaultTargetId={defaultTargetId}
        onCreate={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('starter-test_starter'));
    const select = screen.getByTestId('new-project-target') as HTMLSelectElement;
    await user.selectOptions(select, 'mc-1.90.1');
    expect((await screen.findByTestId('new-project-target-note')).textContent).toBe(
      'Minecraft 1.90.1 (older version) could not be loaded: the file is missing. Choose another version.',
    );
    expect(select.value).toBe(defaultTargetId);
  });
});
