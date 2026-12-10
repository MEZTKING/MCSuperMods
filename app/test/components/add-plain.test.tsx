// @vitest-environment happy-dom
/**
 * Add asks for a name (ADR 0148 D3, B1198): the default view is in plain words over every
 * template on both targets, the id is made from the name (a number added on a clash), an edited
 * id is kept, the name becomes the thing's shown name, and with More options open no field is
 * lost.
 */
import type { ElementTemplate, Json, Project, ResourceLocation } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forbiddenIn } from '../../src/renderer/src/components/ai/ai-words';
import {
  freePath,
  idFromName,
  Modal,
  NewElementDialog,
  type NewElementInput,
} from '../../src/renderer/src/components/NewElementDialog';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { templatesFor } from '../../src/renderer/src/studios/templates';
import { leaksIn } from './plain-sweep';

/**
 * Templates whose line, as their plugin writes it, still names an id or says "element" (the
 * template list is outside B1198; a follow-up for the plugins' owners). The sweep passes them
 * by their whole text; a line put into words leaves the list.
 */
const KNOWN_LEAKS: readonly string[] = [
  'function_tick',
  'function_load',
  'tag_painting_variant_placeable',
  'tag_worldgen_world_preset_normal',
  'block_transformer',
  'context_int_provider',
  'context_float_provider',
  'tag_villager_trade_fletcher',
  'placed_feature_ore',
  'placed_feature_tree',
  'placed_feature_patch',
  'dimension_multi_noise',
  'dimension_single_biome',
  'msm_block_portal_trigger_lit',
  'msm_entity_monster',
];

const kinds = builtInPlugins.flatMap((plugin) => plugin.contributes.elementKinds ?? []);
const pluginTemplates: ElementTemplate[] = builtInPlugins.flatMap(
  (plugin) => plugin.contributes.elementTemplates ?? [],
);
const kindDefault = (kind: string): Json | undefined =>
  kinds.find((entry) => entry.id === kind)?.defaultData;

type TargetEntry = (typeof builtInTargets)[number];
const facts = (entry: TargetEntry) => entry.target;

/** The Add dialog's templates on a target, as the app offers them. */
function templatesOn(entry: TargetEntry): ElementTemplate[] {
  return templatesFor(
    kinds.map((kind) => kind.id),
    pluginTemplates,
  ).filter((template) => template.supports === undefined || template.supports(facts(entry)));
}

const firstTarget = builtInTargets[0] as TargetEntry;

/** The line of the generic entry of a kind without a template (`studios/templates.ts`). */
const GENERIC_LINE = 'An element of this kind with its default data.';

const knownTexts = [
  GENERIC_LINE,
  ...pluginTemplates
    .filter((template) => KNOWN_LEAKS.includes(template.id))
    .map((template) => template.description.slice(0, 160)),
];

/** The default view is plain but for the known template lines. */
function expectPlainAdd(root: HTMLElement): void {
  expect(
    leaksIn(root).filter((leak) => !knownTexts.some((text) => leak.endsWith(`"${text}"`))),
  ).toEqual([]);
}

function renderAdd(
  options: { templates?: ElementTemplate[] } = {},
): ReturnType<typeof vi.fn<(input: NewElementInput) => void>> {
  const onSubmit = vi.fn<(input: NewElementInput) => void>();
  render(
    <NewElementDialog
      namespaces={['demo', 'other']}
      templates={options.templates ?? templatesOn(firstTarget)}
      kindDefault={kindDefault}
      target={facts(firstTarget)}
      onCancel={vi.fn()}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

async function addBlock(name: string): Promise<NewElementInput> {
  const onSubmit = renderAdd();
  const user = userEvent.setup();
  await user.click(screen.getByTestId('template-msm_block_simple'));
  await user.type(screen.getByTestId('new-element-name'), name);
  await user.click(screen.getByTestId('new-element-dialog-submit'));
  expect(onSubmit).toHaveBeenCalledOnce();
  return onSubmit.mock.calls[0]?.[0] as NewElementInput;
}

/** Opens a mod in the UI store whose `demo` namespace holds blocks with `ids`. */
function openMod(ids: readonly ResourceLocation[]): void {
  const project: Project = {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [
      {
        name: 'demo',
        assets: [],
        elements: ids.map((id) => ({
          id,
          kind: 'msm:block',
          formatVersion: 1,
          data: {},
          meta: { createdAt: '2026-12-10T00:00:00.000Z' },
        })),
      },
    ],
  };
  useUiStore.setState({
    snapshot: {
      root: '/demo',
      project,
      dirty: false,
      canUndo: false,
      canRedo: false,
      undoLabel: undefined,
      redoLabel: undefined,
      problems: [],
    },
  });
}

beforeEach(() => {
  window.msmMoreOptionsOpen = true;
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = false;
  localStorage.clear();
  useUiStore.setState({ lastNamespace: null, snapshot: null });
});

describe('Add: the default view', () => {
  for (const entry of builtInTargets) {
    it(`is in plain words over every template on ${entry.target.id}`, () => {
      window.msmMoreOptionsOpen = false;
      const templates = templatesOn(entry);
      render(
        <NewElementDialog
          namespaces={['demo']}
          templates={templates}
          kindDefault={kindDefault}
          target={facts(entry)}
          onCancel={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );
      const dialog = screen.getByTestId('new-element-dialog');
      expect(screen.getAllByRole('radio').length).toBe(templates.length);
      expect(screen.queryByTestId('new-element-namespace')).toBeNull();
      expect(screen.queryByTestId('new-element-id-field')).toBeNull();
      expectPlainAdd(dialog);
    });
  }

  it('names only lines that still leak as known', () => {
    expect(templatesFor(['example:thing'])[0]?.description).toBe(GENERIC_LINE);
    for (const id of KNOWN_LEAKS) {
      const template = pluginTemplates.find((entry) => entry.id === id);
      expect(template, id).toBeDefined();
      expect(forbiddenIn(template?.description ?? '').length, id).toBeGreaterThan(0);
    }
  });

  it('asks for a name in words, with no rule line', () => {
    window.msmMoreOptionsOpen = false;
    renderAdd();
    const name = screen.getByTestId('new-element-name') as HTMLInputElement;
    expect(name.placeholder).toBe('Ruby block');
    expect(name.getAttribute('aria-describedby')).toBeNull();
    expect(screen.getByTestId('new-element-dialog').textContent).not.toMatch(/Lower-case/);
  });

  it('keeps a new namespace warning under More options', async () => {
    window.msmMoreOptionsOpen = false;
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={templatesFor(['minecraft:tag/function'], pluginTemplates)}
        kindDefault={() => ({ values: [] })}
        target={facts(firstTarget)}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('template-function_tick'));
    expect(screen.queryByTestId('new-element-new-namespace')).toBeNull();
    expectPlainAdd(screen.getByTestId('new-element-dialog'));
  });
});

describe('Add: the id made from the name', () => {
  it('makes ids from words', () => {
    expect(idFromName('Ruby block')).toBe('ruby_block');
    expect(idFromName('  Ruby  Ore! ')).toBe('ruby_ore');
    expect(idFromName('block/ore')).toBe('block/ore');
    expect(idFromName('!!!')).toBe('');
    expect(freePath('ruby', (path) => ['ruby', 'ruby_2'].includes(path))).toBe('ruby_3');
  });

  it('makes ruby_block in the first namespace from "Ruby block"', async () => {
    const added = await addBlock('Ruby block');
    expect(added.id).toBe('demo:ruby_block');
    expect(added.kind).toBe('msm:block');
  });

  it('makes the typed words the shown name', async () => {
    const added = await addBlock('Ruby block');
    expect((added.data as { display_name?: unknown }).display_name).toBe('Ruby block');
  });

  it('adds a number on a clash with an element of the open mod', async () => {
    openMod(['demo:ruby_block']);
    expect((await addBlock('Ruby block')).id).toBe('demo:ruby_block_2');
  });

  it('counts on past a taken number', async () => {
    openMod(['demo:ruby_block', 'demo:ruby_block_2']);
    expect((await addBlock('Ruby block')).id).toBe('demo:ruby_block_3');
  });

  it('keeps an edited id when the name changes', async () => {
    const onSubmit = renderAdd();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('template-msm_block_simple'));
    await user.type(screen.getByTestId('new-element-name'), 'Ruby block');
    const idField = screen.getByTestId('new-element-id-field') as HTMLInputElement;
    expect(idField.value).toBe('ruby_block');
    await user.clear(idField);
    await user.type(idField, 'shiny_ruby');
    await user.type(screen.getByTestId('new-element-name'), ' of light');
    expect(idField.value).toBe('shiny_ruby');
    expect(screen.getByTestId('new-element-id').textContent).toBe('Creates demo:shiny_ruby');
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    const added = onSubmit.mock.calls[0]?.[0] as NewElementInput;
    expect(added.id).toBe('demo:shiny_ruby');
    expect((added.data as { display_name?: unknown }).display_name).toBe('Ruby block of light');
  });

  it('says what to do for an empty name or one without letters', async () => {
    const onSubmit = renderAdd();
    const user = userEvent.setup();
    const message = 'Enter a name, for example "Ruby block".';
    await user.click(screen.getByTestId('template-msm_block_simple'));
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    expect(screen.getByRole('alert').textContent).toBe(message);
    await user.type(screen.getByTestId('new-element-name'), '!!!');
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Add: with More options open', () => {
  it('loses no field: the namespace, the id and what it creates', async () => {
    renderAdd();
    await userEvent.setup().click(screen.getByTestId('template-msm_block_simple'));
    await userEvent.setup().type(screen.getByTestId('new-element-name'), 'Ruby block');
    expect((screen.getByTestId('new-element-namespace') as HTMLSelectElement).value).toBe('demo');
    expect((screen.getByTestId('new-element-id-field') as HTMLInputElement).value).toBe(
      'ruby_block',
    );
    expect(screen.getByTestId('new-element-id').textContent).toBe('Creates demo:ruby_block');
  });

  it('opens at the large width', () => {
    renderAdd();
    expect(screen.getByTestId('new-element-dialog').className).toContain('1200px');
  });

  it('gives a dialog the medium width for size medium, as the export dialogs take', () => {
    render(
      <Modal
        title="Export"
        error={null}
        size="medium"
        testId="m"
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      >
        <p>Form</p>
      </Modal>,
    );
    expect(screen.getByTestId('m').className).toContain('640px');
    cleanup();
    render(
      <Modal title="Sure?" error={null} testId="s" onCancel={vi.fn()} onSubmit={vi.fn()}>
        <p>Question</p>
      </Modal>,
    );
    expect(screen.getByTestId('s').className).toContain('440px');
  });
});
