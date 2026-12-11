// @vitest-environment happy-dom
/**
 * The screens over the clash fixture (ADR 0156 D5 and D7, B1242f): two things with one name show
 * their kinds in words, and every row, problem and dialog names its element by id and kind, so
 * each opens, renames and adds the one meant. The session's half (search results, the rename's
 * function lines) is in `test/session/shared-ids-screens-session.test.ts`.
 */

import {
  CommandStack,
  commands,
  createElement,
  findElement,
  type Problem,
  type Project,
  type Reference,
  type ResourceLocation,
} from '@msm/core';
import { dataPackTemplates } from '@msm/plugin-datapack';
import { resourcePackTemplates } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorArea } from '../../src/renderer/src/components/EditorArea';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import { thingCards } from '../../src/renderer/src/components/home/things';
import { kindThingWords, problemElement } from '../../src/renderer/src/components/kind-words';
import {
  idTaken,
  NewElementDialog,
  type NewElementInput,
} from '../../src/renderer/src/components/NewElementDialog';
import { ProblemsPanel } from '../../src/renderer/src/components/ProblemsPanel';
import { RenameElementDialog } from '../../src/renderer/src/components/RenameElementDialog';
import {
  sharedNameLines,
  sharedNameSentence,
} from '../../src/renderer/src/components/shared-name-lines';
import { ThingsToFix } from '../../src/renderer/src/components/ThingsToFix';
import type { SessionSnapshot } from '../../src/renderer/src/session/project-session';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { templatesFor } from '../../src/renderer/src/studios/templates';
import { builtInKindRegistry, elementOf, sharedIdsProject } from '../helpers/shared-ids-fixture';

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_DEFINITION = 'minecraft:item_definition';
const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
const registry = builtInKindRegistry();
const spacesOf = (kind: string) => registry.idSpacesFor(kind);

/** The store showing `project`, as the session's snapshot would. */
function show(project: Project): void {
  useUiStore.setState({
    snapshot: { project, root: '/mods/shared', problems: [] } as unknown as SessionSnapshot,
    selectedId: null,
    selectedKind: null,
  });
}

beforeEach(() => {
  window.msmMoreOptionsOpen = true;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  useUiStore.setState({ snapshot: null, selectedId: null, selectedKind: null });
});

/** The sidebar wired to the store and the editor, as `App.tsx` wires them. */
function SidebarAndEditor() {
  const project = useUiStore((state) => state.snapshot?.project ?? null);
  const selectedId = useUiStore((state) => state.selectedId);
  const selectedKind = useUiStore((state) => state.selectedKind);
  const select = useUiStore((state) => state.select);
  const selected =
    project === null || selectedId === null
      ? null
      : (findElement(project, selectedId, selectedKind ?? undefined) ?? null);
  return (
    <>
      <ElementSidebar
        project={project}
        selectedId={selectedId}
        selectedKind={selectedKind}
        onSelect={(id, kind) => select(kind === undefined ? id : { id, kind })}
        onRemove={vi.fn()}
      />
      <EditorArea element={selected} onApply={vi.fn()} />
    </>
  );
}

const rowsNamed = (id: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid="element-row-${id}"]`),
];

describe('the element list with two things of one name', () => {
  it('shows both rows with their kinds in words, and each opens its own Studio', async () => {
    show(sharedIdsProject());
    render(<SidebarAndEditor />);
    const user = userEvent.setup();
    const rows = rowsNamed('demo:ruby');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Ruby: how the block looks',
      'Ruby: how the item looks',
    ]);
    expect(rows.map((row) => row.dataset.kind)).toEqual([BLOCK_STATE, ITEM_DEFINITION]);
    // The tags, the features, the loot table and the recipe of one name say theirs too.
    expect(rowsNamed('demo:ores').map((row) => row.textContent)).toEqual([
      'Ores: block tag',
      'Ores: item tag',
    ]);
    expect(rowsNamed('demo:spring').map((row) => row.textContent)).toEqual([
      'Spring: the feature',
      'Spring: where the feature goes',
    ]);
    expect(
      rowsNamed('demo:ruby_block')
        .map((row) => row.textContent)
        .sort(),
    ).toEqual(['Ruby block: how it is made', 'Ruby block: what it drops']);
    // A name held once stays a plain name, and names no kind to the host.
    expect(rowsNamed('demo:ruby_tools').map((row) => row.textContent)).toEqual(['Ruby tools']);
    expect(rowsNamed('demo:ruby_tools')[0]?.dataset.kind).toBeUndefined();

    for (const kind of [ITEM_DEFINITION, BLOCK_STATE]) {
      const row = rowsNamed('demo:ruby').find((entry) => entry.dataset.kind === kind);
      await user.click(row as HTMLElement);
      expect(useUiStore.getState()).toMatchObject({ selectedId: 'demo:ruby', selectedKind: kind });
      expect(screen.getByTestId('element-kind').textContent).toBe(`(${kind})`);
      const after = rowsNamed('demo:ruby');
      expect(after.find((entry) => entry.dataset.kind === kind)?.getAttribute('aria-current')).toBe(
        'true',
      );
      expect(
        after.find((entry) => entry.dataset.kind !== kind)?.getAttribute('aria-current'),
      ).toBeNull();
    }
  });

  it('says the kinds only while both rows are shown', async () => {
    show(sharedIdsProject());
    render(<SidebarAndEditor />);
    await userEvent.setup().type(screen.getByTestId('sidebar-search'), 'Recipes');
    expect(rowsNamed('demo:ruby_block').map((row) => row.textContent)).toEqual(['Ruby block']);
    // The row still names its kind to the host: the other thing is in the mod.
    expect(rowsNamed('demo:ruby_block')[0]?.dataset.kind).toBe('minecraft:recipe');
  });

  it('names the kind when a row is removed', async () => {
    const onRemove = vi.fn();
    render(
      <ElementSidebar
        project={sharedIdsProject()}
        selectedId={null}
        onSelect={vi.fn()}
        onRemove={onRemove}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove Ores: item tag' }));
    expect(onRemove).toHaveBeenCalledWith('demo:ores', 'minecraft:tag/item');
  });
});

describe('problems on one of two things with one name', () => {
  const problem: Problem = {
    severity: 'error',
    code: 'schema.type',
    elementId: 'demo:ruby' as ResourceLocation,
    elementKind: ITEM_DEFINITION,
    path: '/model',
    message: 'Expected an object.',
  };

  it('opens its own element from the problems panel', async () => {
    const project = sharedIdsProject();
    show(project);
    const onNavigate = vi.fn((entry: Problem) =>
      useUiStore.getState().navigateTo(problemElement(entry), entry.path ?? null),
    );
    render(<ProblemsPanel project={project} problems={[problem]} onNavigate={onNavigate} />);
    const row = screen.getByTestId('problem-row');
    expect(row.textContent).toContain('Ruby: how the item looks');
    await userEvent.setup().click(within(row).getAllByRole('button')[0] as HTMLElement);
    expect(useUiStore.getState()).toMatchObject({
      selectedId: 'demo:ruby',
      selectedKind: ITEM_DEFINITION,
      selectedPointer: '/model',
    });
  });

  it('says which one in Things to fix, keeps both and shows each', async () => {
    const project = sharedIdsProject();
    show(project);
    const onShow = vi.fn((entry: Problem) =>
      useUiStore.getState().navigateTo(problemElement(entry), entry.path ?? null),
    );
    // The same problem on both things of one name: neither is folded into the other.
    const blockProblem: Problem = { ...problem, elementKind: BLOCK_STATE };
    render(<ThingsToFix project={project} problems={[problem, blockProblem]} onShow={onShow} />);
    const texts = screen
      .getAllByTestId(/^things-to-fix-\d+-text$/)
      .map((entry) => entry.textContent ?? '');
    expect(texts.some((text) => text.includes('Ruby (how the item looks)'))).toBe(true);
    expect(texts.some((text) => text.includes('Ruby (how the block looks)'))).toBe(true);
    const shows = screen.getAllByTestId(/^things-to-fix-\d+-show$/);
    expect(shows).toHaveLength(2);
    const user = userEvent.setup();
    for (const button of shows) {
      await user.click(button);
      expect(useUiStore.getState().selectedKind).toBe(onShow.mock.lastCall?.[0].elementKind);
    }
    expect(new Set(onShow.mock.calls.map(([entry]) => entry.elementKind))).toEqual(
      new Set([ITEM_DEFINITION, BLOCK_STATE]),
    );
  });
});

describe('the rename dialog on a shared name (ADR 0156 D5)', () => {
  /** The function line naming `demo:ruby`, as the session sets it apart. */
  const line: Reference = {
    from: 'demo:ruby_tools' as ResourceLocation,
    fromKind: 'minecraft:function',
    path: '/lines/2',
    registry: '',
    to: 'demo:ruby',
    range: { start: 46, end: 55 },
  };

  it('lists the function lines unticked under the sentence, and gives back the ticked ones', async () => {
    const project = sharedIdsProject();
    const block = elementOf(project, 'demo:ruby', BLOCK_STATE);
    if (block === undefined) throw new Error('no block state');
    const apart = sharedNameLines(project, block, [line]);
    expect(apart).toMatchObject({
      thing: 'Ruby (how the block looks)',
      other: 'Ruby (how the item looks)',
      lines: [
        {
          where: 'Ruby tools, line 3',
          text: 'execute if block ~ ~-1 ~ #demo:ores run say demo:ruby',
        },
      ],
    });
    const onSubmit = vi.fn();
    render(
      <RenameElementDialog
        id={'demo:ruby' as ResourceLocation}
        references={0}
        apart={apart}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    const lines = await screen.findByTestId('rename-shared-lines');
    expect(sharedNameSentence('demo:ruby', apart)).toBe(
      'These function lines name demo:ruby, which is also the name of Ruby (how the item looks). Tick the ones that mean this Ruby (how the block looks).',
    );
    expect(lines.textContent).toContain(sharedNameSentence('demo:ruby', apart));
    expect(lines.textContent).toContain('Ruby tools, line 3');
    const box = within(lines).getByRole('checkbox') as HTMLInputElement;
    expect(box.checked).toBe(false);
    const user = userEvent.setup();
    const input = screen.getByTestId('rename-input');
    await user.clear(input);
    await user.type(input, 'demo:garnet');
    await user.click(screen.getByTestId('rename-dialog-submit'));
    expect(onSubmit).toHaveBeenLastCalledWith('demo:garnet', []);
    await user.click(box);
    await user.click(screen.getByTestId('rename-dialog-submit'));
    expect(onSubmit).toHaveBeenLastCalledWith('demo:garnet', [line]);
  });

  it('keeps the dialog as it was for a name held once', async () => {
    const onSubmit = vi.fn();
    render(
      <RenameElementDialog
        id={'demo:ruby_tools' as ResourceLocation}
        references={0}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.queryByTestId('rename-shared-lines')).toBeNull();
    const user = userEvent.setup();
    const input = screen.getByTestId('rename-input');
    await user.clear(input);
    await user.type(input, 'demo:tools');
    await user.click(screen.getByTestId('rename-dialog-submit'));
    expect(onSubmit).toHaveBeenCalledWith('demo:tools');
    expect(onSubmit.mock.calls[0]).toHaveLength(1);
  });
});

describe('Add to your mod with names other things hold (ADR 0156 D7)', () => {
  const templates = templatesFor(
    ['minecraft:recipe', 'minecraft:tag/block', ITEM_DEFINITION],
    [...resourcePackTemplates, ...dataPackTemplates],
  );

  it('takes a name only when the spaces meet', () => {
    const elements = sharedIdsProject().namespaces.flatMap((namespace) => namespace.elements);
    expect(idTaken(elements, 'demo:ruby', 'minecraft:recipe', spacesOf)).toBe(false);
    expect(idTaken(elements, 'demo:ruby', ITEM_DEFINITION, spacesOf)).toBe(true);
    expect(idTaken(elements, 'demo:ores', 'minecraft:tag/fluid', spacesOf)).toBe(false);
    expect(idTaken(elements, 'demo:ores', 'minecraft:tag/block', spacesOf)).toBe(true);
    // Without the spaces, the rule before ADR 0156: any thing with the name takes it.
    expect(idTaken(elements, 'demo:ruby', 'minecraft:recipe')).toBe(true);
  });

  /** The dialog over the fixture, adding through core's command with the kinds' spaces. */
  async function add(template: string, name: string) {
    const stack = new CommandStack(sharedIdsProject());
    show(stack.state);
    const onSubmit = vi.fn((input: NewElementInput) => {
      stack.execute(
        commands.addElement(createElement({ id: input.id, kind: input.kind, data: input.data }), {
          spaces: spacesOf,
        }),
      );
    });
    render(
      <NewElementDialog
        namespaces={['demo']}
        templates={templates}
        kindDefault={() => undefined}
        target={target}
        spacesOf={spacesOf}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId(`template-${template}`));
    const input = screen.getByTestId('new-element-name');
    await user.clear(input);
    await user.type(input, name);
    return { stack, onSubmit, user };
  }

  it('allows a name used only by a thing of another space', async () => {
    const { stack, onSubmit, user } = await add('recipe_shaped', 'Ruby');
    expect(screen.getByTestId('new-element-id').textContent).toBe('Creates demo:ruby');
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      id: 'demo:ruby',
      kind: 'minecraft:recipe',
    });
    expect(elementOf(stack.state, 'demo:ruby', 'minecraft:recipe')).toBeDefined();
    expect(elementOf(stack.state, 'demo:ruby', ITEM_DEFINITION)).toBeDefined();
    expect(elementOf(stack.state, 'demo:ruby', BLOCK_STATE)).toBeDefined();
  });

  it('numbers a name of its own space, and refuses a clash typed by hand', async () => {
    const { stack, user } = await add('item_definition', 'Ruby');
    expect(screen.getByTestId('new-element-id').textContent).toBe('Creates demo:ruby_2');
    const field = screen.getByTestId('new-element-id-field');
    await user.clear(field);
    await user.type(field, 'ruby');
    await user.click(screen.getByTestId('new-element-dialog-submit'));
    expect(screen.getByRole('alert').textContent).toMatch(/demo:ruby/);
    const named = stack.state.namespaces[0]?.elements.filter((entry) => entry.id === 'demo:ruby');
    expect(named).toHaveLength(2);
  });
});

describe('kind words', () => {
  it('reads a tag registry and falls back to the kind’s words', () => {
    expect(kindThingWords('minecraft:tag/entity_type')).toBe('mob tag');
    expect(kindThingWords('minecraft:damage_type')).toBe('damage type');
    expect(kindThingWords(BLOCK_STATE)).toBe('how the block looks');
  });
});

describe('My things with two cards of one name', () => {
  it('keys each card by its kind, and keeps the key of a name held once', () => {
    const made = (id: string, kind: string) =>
      ({ formatVersion: 1, id, kind, data: {}, meta: { createdAt: '' } }) as never;
    const project = {
      namespaces: [
        {
          name: 'demo',
          elements: [
            made('demo:ruby', 'msm:block'),
            made('demo:ruby', 'msm:entity'),
            made('demo:opal', 'msm:item'),
          ],
          assets: [],
        },
      ],
    } as never;
    expect(thingCards(project).map((card) => [card.key, card.what])).toEqual([
      ['demo:opal', 'Item'],
      ['demo:ruby#msm:block', 'Block'],
      ['demo:ruby#msm:entity', 'Mob'],
    ]);
  });
});
