// @vitest-environment happy-dom

/**
 * **Save as a template…**'s dialog and the Studio header's button (ADR 0161 D4; B1459): the
 * fields and ticks, a refused save's words, the saved record, and the header's button shown only
 * with its handler. The mod is a library example (MSM's own pictures); main's side is a stub.
 */

import { createMemoryFileSystem, type Element, type Project } from '@msm/core';
import { readTemplateEntries } from '@msm/core/template';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorArea } from '../../src/renderer/src/components/EditorArea';
import SaveTemplateDialog from '../../src/renderer/src/components/templates/SaveTemplateDialog';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { buildSessionReferenceIndex } from '../../src/renderer/src/session/references';
import { sessionSavePorts } from '../../src/renderer/src/templates/save/ports';
import type { TemplateRecord } from '../../src/shared/templates';
import { newSession } from '../session-fixture';
import { element } from './fixtures';

afterEach(cleanup);

/** Main's side without My templates (the tests that save pass their own ports). */
const BRIDGE = { app: { info: async () => ({ version: '9.9.0' }) } } as never;

/** A mod opened from a library example (as `test/templates/fixture.ts` does). */
async function exampleMod(exampleId: string) {
  const { session } = newSession(createMemoryFileSystem());
  const example = session.library.examples.find((entry) => entry.id === exampleId);
  if (example === undefined) throw new Error(`No example ${exampleId}`);
  const opened = await session.newProject({ bundle: example });
  if (!opened.ok) throw new Error('The example did not open.');
  return { session, project: session.snapshot.project as Project };
}

vi.mock('../../src/renderer/src/liveviews/BundleLiveView', () => ({
  default: (props: { element: Element }) => (
    <p data-testid="stub-live-view">{`${props.element.kind} ${props.element.id}`}</p>
  ),
}));

function stubTemplates() {
  return {
    list: vi.fn(async () => []),
    save: vi.fn(async (request: { entries: { path: string; bytes: Uint8Array }[] }) => {
      const { manifest } = readTemplateEntries(request.entries);
      return {
        ok: true as const,
        record: {
          id: manifest.id,
          version: manifest.version,
          sha256: '0'.repeat(64),
          size: 1,
          source: 'made-here',
          from: null,
          savedAt: '2026-12-17T00:00:00.000Z',
          manifest,
          hasPicture: true,
        } satisfies TemplateRecord,
      };
    }),
  };
}

describe('the Save as a template dialog (B1459)', () => {
  it('asks for the fields and the tick, lists what goes in with its live view, and saves', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    const templates = stubTemplates();
    const onSaved = vi.fn();
    const chosen = [{ id: 'demo:amber_ore', kind: 'msm:block' }];
    render(
      <SaveTemplateDialog
        project={project as Project}
        chosen={chosen}
        session={session}
        ports={{
          ...sessionSavePorts(project, session, {
            templates: templates as never,
            appVersion: async () => '9.9.0',
            plugins: builtInPlugins,
            references: async (inMemory) =>
              buildSessionReferenceIndex(inMemory, session.registry, await session.schemas()).all(),
          }),
          // The reference index and lowering run in the model's own tests (node); here, none.
          references: async () => [],
          lower: async () => [],
        }}
        bridge={BRIDGE}
        plugins={builtInPlugins}
        references={async () => []}
        onSaved={onSaved}
        onClose={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    expect((screen.getByTestId('save-template-title') as HTMLInputElement).value).toBe('Amber Ore');
    expect(
      (screen.getByTestId('save-template-licence-CC-BY-4.0') as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByTestId('save-template-licence').textContent).toContain(
      'CC BY 4.0: Anyone may use it in their mods, crediting you.',
    );
    expect((screen.getByTestId('save-template-own') as HTMLInputElement).checked).toBe(false);
    // What goes in, with a live view of the first.
    expect(screen.getByTestId('save-template-things').textContent).toContain('Amber Ore');
    expect(screen.getByTestId('save-template-files').textContent).toContain(
      'textures/block/amber_ore.png',
    );
    expect((await screen.findByTestId('stub-live-view')).textContent).toBe(
      'msm:block demo:amber_ore',
    );
    // The recipe that uses it is offered unticked, with its sentence.
    const recipe = screen.getByTestId(
      'save-template-tick-demo:amber_from_smelting',
    ) as HTMLInputElement;
    expect(recipe.checked).toBe(false);
    expect(screen.getByTestId('save-template-needed').textContent).toContain(
      'The recipe Amber from smelting uses Amber Ore, which is in the template: include it too?',
    );
    await user.click(recipe);
    expect(screen.getByTestId('save-template-things').textContent).toContain('Amber from smelting');

    // Refused in words without the sentence and the tick.
    await user.click(screen.getByTestId('save-template-submit'));
    expect((await screen.findByTestId('save-template-refused')).textContent).toContain(
      "Tick that the pictures and sounds are your own, not Minecraft's.",
    );
    expect(screen.getByTestId('save-template-refused').textContent).toContain(
      'Say in one sentence what the template is.',
    );
    expect(templates.save).not.toHaveBeenCalled();

    await user.type(screen.getByTestId('save-template-description'), 'An ore that drops ambers.');
    await user.clear(screen.getByTestId('save-template-author'));
    await user.type(screen.getByTestId('save-template-author'), 'MSM tests');
    await user.selectOptions(screen.getByTestId('save-template-category'), 'Recipes and loot');
    await user.click(screen.getByTestId('save-template-licence-CC0-1.0'));
    await user.click(screen.getByTestId('save-template-own'));
    await user.click(screen.getByTestId('save-template-submit'));
    const saved = await screen.findByTestId('save-template-saved', {}, { timeout: 10_000 });
    expect(saved.textContent).toContain('Amber Ore 1.0.0 is in My templates.');
    expect(saved.textContent).toContain('Works on: Java');
    expect(onSaved).toHaveBeenCalledTimes(1);
    const { manifest, bundle } = readTemplateEntries(
      templates.save.mock.calls[0]?.[0].entries ?? [],
    );
    expect(manifest).toMatchObject({
      id: 'msm_tests.amber_ore',
      category: 'Recipes and loot',
      licence: 'CC0-1.0',
      description: 'An ore that drops ambers.',
      author: 'MSM tests',
    });
    expect(bundle.elements.some((entry) => entry.kind === 'minecraft:recipe')).toBe(true);
    expect(screen.getByTestId('save-template-submit').textContent).toBe('Close');
  }, 30_000);

  it('says templates cannot be kept without main’s store', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    render(
      <SaveTemplateDialog
        project={project as Project}
        chosen={[{ id: 'demo:amber_ore', kind: 'msm:block' }]}
        session={session}
        bridge={BRIDGE}
        plugins={builtInPlugins}
        references={async () => []}
        onClose={vi.fn()}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('save-template-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('save-template-refused').textContent).toContain(
        'Templates cannot be kept in this window.',
      ),
    );
  });
});

describe('the Studio header’s Save as a template… (B1459)', () => {
  it('is shown with its handler and calls it with the open thing', async () => {
    const thing = element('demo:ruby', 'msm:item', { name: 'Ruby' });
    const onSaveAsTemplate = vi.fn();
    const { rerender } = render(
      <EditorArea element={thing} onApply={vi.fn()} onSaveAsTemplate={onSaveAsTemplate} />,
    );
    const button = screen.getByTestId('editor-save-template');
    expect(button.textContent).toBe('Save as a template…');
    await userEvent.setup().click(button);
    expect(onSaveAsTemplate).toHaveBeenCalledWith(thing);
    rerender(<EditorArea element={thing} onApply={vi.fn()} />);
    expect(screen.queryByTestId('editor-save-template')).toBeNull();
  });
});
