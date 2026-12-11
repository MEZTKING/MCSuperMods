// @vitest-environment happy-dom
import type { Element, Json, Project } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  type CreatorCreated,
  CreatorDialog,
  type CreatorEditRequest,
  type CreatorStart,
} from '../../src/renderer/src/components/creator/CreatorDialog';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import { aiSession } from './ai-fixtures';
import { warmCreator } from './creator-warm';
import { PRELOAD_TIMEOUT_MS } from './lazy-chunks';

// The preview pane is a lazy chunk (B1057), and the first opening pays once for the schema
// context's first parse, the first pictures drawn and the preview's first render: one gear set is
// opened and closed here (`warmCreator`), with the warm-up's own wait, so none of that falls
// inside the first test's one-second `findBy` (on a loaded machine it overran even this
// `beforeAll`'s, "Unable to find creator-tab-elements", 2026-12-11).
beforeAll(() => warmCreator(), PRELOAD_TIMEOUT_MS);

afterEach(cleanup);

const SET_ID = 'set-1';

function projectOf(session: ProjectSession): Project {
  return session.snapshot.project as Project;
}

function renderDialog(
  session: ProjectSession,
  options: {
    edit?: CreatorEditRequest;
    start?: CreatorStart;
    onCreated?: (result: CreatorCreated) => void;
  } = {},
) {
  const onClose = vi.fn();
  const onCreated = vi.fn(options.onCreated ?? (() => {}));
  const view = render(
    <CreatorDialog
      session={session}
      project={projectOf(session)}
      namespaces={['demo']}
      edit={options.edit ?? null}
      start={options.start ?? null}
      folders={session.target.folders.resource}
      readProjectAsset={(namespace, path) => session.readAsset(namespace, path).catch(() => null)}
      vanilla={null}
      onClose={onClose}
      onCreated={onCreated}
      newSetId={() => SET_ID}
      webgl={false}
      debounceMs={5}
    />,
  );
  return { onClose, onCreated, view, user: userEvent.setup() };
}

async function openGearSet(session: ProjectSession) {
  const setup = renderDialog(session);
  await setup.user.click(screen.getByTestId('creator-flow-gear-set'));
  await screen.findByTestId('creator-tab-elements');
  return setup;
}

function element(session: ProjectSession, id: string): Element | undefined {
  return projectOf(session)
    .namespaces.flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === id);
}

describe('CreatorDialog', () => {
  it('lists the flows in their groups', async () => {
    const { session } = await aiSession();
    renderDialog(session);
    const gear = screen.getByTestId('creator-group-gear');
    expect(within(gear).getByTestId('creator-flow-gear-set').textContent).toContain('Gear set');
    expect(
      within(screen.getByTestId('creator-group-blocks')).getByTestId('creator-flow-simple-block'),
    ).toBeTruthy();
    expect(screen.getByTestId('creator-group-food')).toBeTruthy();
    expect(screen.getByTestId('creator-group-scripts')).toBeTruthy();
    expect((screen.getByTestId('creator-create') as HTMLButtonElement).disabled).toBe(true);
  });

  it('previews the bundle and rebuilds it after a field changes', async () => {
    const { session } = await aiSession();
    const { user } = await openGearSet(session);
    // Items: every piece with its generated texture.
    const sword = await screen.findByTestId('creator-item-demo:ruby_sword');
    expect(sword.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(sword.textContent).toContain('Ruby Sword');
    expect(screen.getAllByTestId(/^creator-item-/)).toHaveLength(10);

    await user.click(screen.getByTestId('creator-tab-elements'));
    expect(screen.getByTestId('creator-element-demo:ruby_sword').dataset.status).toBe('create');
    // The blank project's pack.mcmeta conflicts.
    expect(screen.getByTestId('creator-conflict-demo:pack')).toBeTruthy();

    const name = screen.getByTestId('param-material_name');
    // One edit: typed a key at a time, each key past the 5 ms debounce rebuilt the whole set
    // (ten pictures drawn and encoded), which a loaded machine took far past the timeout.
    await user.clear(name);
    await user.paste('Sapphire');
    await waitFor(() =>
      expect(screen.getByTestId('creator-element-demo:sapphire_sword')).toBeTruthy(),
    );
    expect(screen.queryByTestId('creator-element-demo:ruby_sword')).toBeNull();
  });

  it('shows recipes, armour layers and stats', async () => {
    const { session } = await aiSession();
    const { user } = await openGearSet(session);
    await user.click(screen.getByTestId('creator-tab-recipes'));
    const recipes = screen.getByTestId('creator-recipes');
    expect(within(recipes).getByLabelText('demo:ruby_sword_from_ruby')).toBeTruthy();
    await user.click(screen.getByTestId('creator-tab-armour'));
    expect(screen.getByTestId('creator-armour-layer-1').getAttribute('src')).toMatch(/^data:/);
    expect(screen.getByTestId('creator-armour-layer-2')).toBeTruthy();
    expect(screen.getByText(/WebGL is disabled/)).toBeTruthy();
    await user.click(screen.getByTestId('creator-tab-stats'));
    expect(screen.getByTestId('creator-stats-demo:ruby_helmet').textContent).toContain(
      '3 armour points',
    );
  });

  it('shows the field errors and blocks Create while a value is invalid', async () => {
    const { session } = await aiSession();
    const { user } = await openGearSet(session);
    await user.clear(screen.getByTestId('param-material_name'));
    expect(await screen.findByTestId('param-material_name-error')).toBeTruthy();
    expect((screen.getByTestId('creator-create') as HTMLButtonElement).disabled).toBe(true);
  });

  it('creates the set as one undo step labelled with the flow', async () => {
    const { session } = await aiSession();
    const { user, onCreated } = await openGearSet(session);
    await user.click(screen.getByTestId('param-pieces-hoe'));
    await waitFor(() => expect(screen.queryByTestId('creator-item-demo:ruby_hoe')).toBeNull());
    await user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const result = onCreated.mock.calls[0]?.[0] as CreatorCreated;
    expect(result.label).toBe('Create Gear set');
    expect(result.created).toContain('demo:ruby_sword');
    expect(session.snapshot.undoLabel).toBe('Create Gear set');
    expect(element(session, 'demo:ruby_hoe')).toBeUndefined();
    expect(element(session, 'demo:ruby_helmet')?.meta.creator).toMatchObject({
      flowId: 'gear-set',
      setId: SET_ID,
      generatedId: 'demo:ruby_helmet',
    });
    expect(element(session, 'demo:ruby_helmet')?.meta.creator?.values.pieces).not.toContain('hoe');
  });

  it('reopens a set with its values and lists hand-edited pieces under "Kept your edits"', async () => {
    const { session } = await aiSession();
    const first = await openGearSet(session);
    await first.user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(first.onCreated).toHaveBeenCalled());
    cleanup();
    const sword = element(session, 'demo:ruby_sword') as Element;
    session.setElementData('demo:ruby_sword', { ...(sword.data as object), edited: 1 } as Json);
    const helmet = element(session, 'demo:ruby_helmet') as Element;
    const meta = helmet.meta.creator;
    if (meta === undefined) throw new Error('No meta.creator');

    const { user, onCreated } = renderDialog(session, {
      edit: { flowId: meta.flowId, setId: meta.setId, values: meta.values, namespace: 'demo' },
    });
    expect(screen.getByRole('heading', { name: 'Edit: Gear set' })).toBeTruthy();
    expect((screen.getByTestId('param-material_name') as HTMLInputElement).value).toBe('Ruby');
    const kept = await screen.findByTestId('creator-kept-demo:ruby_sword');
    expect(kept.closest('section')?.getAttribute('aria-label')).toBe('Kept your edits');
    expect(screen.getByTestId('creator-element-demo:ruby_helmet').dataset.status).toBe('unchanged');

    fireEvent.input(screen.getByTestId('param-colour'), { target: { value: '#2050e0' } });
    await waitFor(() =>
      expect(
        screen.getByTestId('creator-element-demo:textures/item/ruby_helmet.png').dataset.status,
      ).toBe('replace'),
    );
    // The helmet's data does not depend on the colour; only its stored values change.
    expect(screen.getByTestId('creator-element-demo:ruby_helmet').dataset.status).toBe('unchanged');
    expect(screen.getByTestId('creator-kept-demo:ruby_sword')).toBeTruthy();
    expect(
      (screen.getByTestId('creator-overwrite-demo:ruby_sword') as HTMLInputElement).checked,
    ).toBe(false);
    await user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(session.snapshot.undoLabel).toBe('Update Gear set');
    expect(element(session, 'demo:ruby_sword')?.data).toMatchObject({ edited: 1 });
    expect(element(session, 'demo:ruby_helmet')?.meta.creator?.values.colour).toBe('#2050e0');
  });

  it('Cancel closes without changing the project', async () => {
    const { session } = await aiSession();
    const before = session.snapshot.project;
    const { user, onClose } = await openGearSet(session);
    await user.click(screen.getByTestId('creator-cancel'));
    expect(onClose).toHaveBeenCalled();
    expect(session.snapshot.project).toBe(before);
  });

  it('opens on a new set with given answers, dropping the ones that fail the check (B657)', async () => {
    const { session } = await aiSession();
    const { user, onCreated } = renderDialog(session, {
      start: {
        flowId: 'weapon',
        values: {
          weapon_name: 'Blue Sword',
          colour: '#3355ff',
          weapon_type: 'sword',
          // Not a choice of the question, a number of the wrong type, no such question.
          tier: 'plastic',
          durability: 'lots',
          wings: true,
        },
        note: 'Filled in from your words: blue, sword.',
      },
    });
    expect(screen.queryByTestId('creator-flows')).toBeNull();
    expect(screen.getByTestId('creator-start-note').textContent).toBe(
      'Filled in from your words: blue, sword.',
    );
    expect((screen.getByTestId('param-weapon_name') as HTMLInputElement).value).toBe('Blue Sword');
    expect((screen.getByTestId('param-tier') as HTMLSelectElement).value).toBe('iron');
    expect((screen.getByTestId('param-durability') as HTMLInputElement).value).toBe('500');
    // The preview follows the given answers.
    await waitFor(() =>
      expect(screen.getByTestId('creator-create').hasAttribute('disabled')).toBe(false),
    );
    await user.click(screen.getByTestId('creator-tab-elements'));
    expect(screen.getByTestId('creator-element-demo:blue_sword').dataset.status).toBe('create');
    // And follows an edit as it follows typed answers.
    const name = screen.getByTestId('param-weapon_name');
    await user.clear(name);
    await user.paste('Sky Blade');
    await waitFor(() => expect(screen.getByTestId('creator-element-demo:sky_blade')).toBeTruthy());
    await user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(session.snapshot.undoLabel).toBe('Create Weapon');
    expect(element(session, 'demo:sky_blade')?.meta.creator).toMatchObject({
      flowId: 'weapon',
      setId: SET_ID,
      values: { weapon_type: 'sword', colour: '#3355ff', tier: 'iron' },
    });
  });

  it('opens the picker when the given flow is unknown, and drops the note on Back', async () => {
    const { session } = await aiSession();
    const first = renderDialog(session, { start: { flowId: 'no-such-flow', values: {} } });
    expect(screen.getByTestId('creator-flows')).toBeTruthy();
    first.view.unmount();
    const { user } = renderDialog(session, {
      start: { flowId: 'food', values: { food_name: 'Blue Pie' }, note: 'From your words.' },
    });
    expect(screen.getByTestId('creator-start-note')).toBeTruthy();
    await user.click(screen.getByTestId('creator-back'));
    await user.click(screen.getByTestId('creator-flow-food'));
    expect(screen.queryByTestId('creator-start-note')).toBeNull();
    expect((screen.getByTestId('param-food_name') as HTMLInputElement).value).toBe('Ruby Apple');
  });
});
