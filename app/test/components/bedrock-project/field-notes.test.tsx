// @vitest-environment happy-dom
/**
 * Bedrock's field notes on the screen (ADR 0160 D3; B1436): the schema form says a note at its
 * field, at a list item and once at a group's head, a part form says those under its value; a
 * section says its note where its More options is; the editor says the rest at the Studio's head
 * (and drops a note once its field is on the screen), the name parts at the Name section with
 * **Fix it** (the rename with references once) and the Bedrock name field kept to Bedrock's rules
 * as the user types; Things to fix lists the lines with Show me and Fix it. A Java mod shows
 * none of it and loads nothing. Made-up plans; the plan's hook is replaced.
 */
import type { Element, Json, Problem, Project, ResourceLocation } from '@msm/core';
import type { BedrockIdentifierFacts } from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notesBase } from '../../../src/renderer/src/bedrock-project/notes';
import type { BedrockPlanState } from '../../../src/renderer/src/bedrock-project/plan-store';
import { EditorArea } from '../../../src/renderer/src/components/EditorArea';
import { ThingsToFix } from '../../../src/renderer/src/components/ThingsToFix';
import { SchemaForm } from '../../../src/renderer/src/forms';
import { type FormNotes, FormNotesContext } from '../../../src/renderer/src/forms/context';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { Section } from '../../../src/renderer/src/studios/worldgen/parts';
import type { BedrockProjectPlan } from '../../../src/shared/bedrock-export';

/** The plan the replaced hook gives. */
let planState: BedrockPlanState = { kind: 'off' };

vi.mock('../../../src/renderer/src/bedrock-project/use-bedrock-plan', async (actual) => {
  const real = (await actual()) as Record<string, unknown>;
  const { useSyncExternalStore } = await import('react');
  return {
    ...real,
    useBedrockPlan: () =>
      useSyncExternalStore(
        (listener: () => void) => {
          planListeners.add(listener);
          return () => planListeners.delete(listener);
        },
        () => planState,
      ),
  };
});

const planListeners = new Set<() => void>();
function setPlan(next: BedrockPlanState): void {
  planState = next;
  for (const listener of [...planListeners]) listener();
}

const RULES: BedrockIdentifierFacts = {
  pattern: '^[a-z0-9_]+$',
  replaced: ['-', '.', '/'],
  replacement: '_',
  reserved: ['minecon', 'minecraft'],
  maxLength: null,
};

afterEach(() => {
  cleanup();
  planState = { kind: 'off' };
  delete (globalThis as { msm?: unknown }).msm;
});

beforeEach(() => {
  // The window's channels, for the identifier rules of the version.
  (globalThis as { msm?: unknown }).msm = {
    bedrockExport: {
      facts: async () => ({ ok: true, facts: { identifiers: RULES } }),
    },
  };
});

const DATA = {
  components: { 'msm:weathering': { stages: 3 }, 'msm:light': 4 },
  goals: [{ type: 'swoop' }, { type: 'roost' }],
};

const NODE: SchemaNode = {
  kind: 'struct',
  spreads: [],
  fields: [
    {
      key: 'components',
      optional: true,
      type: {
        kind: 'struct',
        spreads: [],
        fields: [
          {
            key: 'msm:weathering',
            optional: true,
            type: {
              kind: 'struct',
              spreads: [],
              fields: [
                { key: 'stages', optional: true, type: { kind: 'number', numberKind: 'int' } },
              ],
            },
          },
          { key: 'msm:light', optional: true, type: { kind: 'number', numberKind: 'int' } },
        ],
      },
    },
    {
      key: 'goals',
      optional: true,
      type: {
        kind: 'list',
        item: {
          kind: 'struct',
          spreads: [],
          fields: [{ key: 'type', optional: true, type: { kind: 'string' } }],
        },
      },
    },
  ],
};

/** Notes as the field notes' chunk gives them: each by pointer, and those under a form's value. */
function notesOf(fields: Record<string, string>, data: Json = DATA): FormNotes {
  const all = new Map(
    Object.entries(fields).map(([path, message]) => [
      path,
      [{ path, message, severity: 'warning' as const }],
    ]),
  );
  return {
    fields: all,
    under(value) {
      const base = notesBase(data, value);
      if (base === null) return undefined;
      const here = new Map(
        [...all]
          .filter(([at]) => at === base || at.startsWith(`${base}/`))
          .map(([at, list]) => [at.slice(base.length), list] as const),
      );
      return { base, fields: here };
    },
  };
}

describe('the schema form in a mod made for Bedrock', () => {
  it('says a note at its field and at a list item, by pointer', () => {
    const { container } = render(
      <FormNotesContext.Provider
        value={notesOf({
          '/components/msm:light': 'Bedrock changes this: brought inside.',
          '/goals/1': 'Bedrock leaves this out: no roost.',
        })}
      >
        <SchemaForm node={NODE} value={DATA} onChange={vi.fn()} />
      </FormNotesContext.Provider>,
    );
    const light = container.querySelector('[data-pointer="/components/msm:light"]');
    expect(light?.textContent).toContain('Bedrock changes this: brought inside.');
    const roost = container.querySelector('[data-pointer="/goals/1"]');
    expect(roost?.textContent).toContain('Bedrock leaves this out: no roost.');
    const swoop = container.querySelector('[data-pointer="/goals/0"]');
    expect(swoop?.textContent).not.toContain('Bedrock');
    expect(container.querySelector('fieldset')?.getAttribute('data-bedrock-base')).toBe('');
  });

  it('says a group’s note once at its head', () => {
    const { container } = render(
      <FormNotesContext.Provider
        value={notesOf({ '/goals': 'Bedrock leaves all of this out: no goals.' })}
      >
        <SchemaForm node={NODE} value={DATA} onChange={vi.fn()} />
      </FormNotesContext.Provider>,
    );
    expect(screen.getAllByText('Bedrock leaves all of this out: no goals.')).toHaveLength(1);
    const goals = container.querySelector('[data-pointer="/goals"]');
    expect(goals?.textContent).toContain('no goals');
  });

  it('says in a part’s form the notes under its value, at their place in it', () => {
    const part = DATA.components;
    const { container } = render(
      <FormNotesContext.Provider value={notesOf({ '/components/msm:light': 'Changed.' })}>
        <SchemaForm
          node={NODE.kind === 'struct' ? (NODE.fields[0]?.type as SchemaNode) : NODE}
          value={part}
          onChange={vi.fn()}
        />
      </FormNotesContext.Provider>,
    );
    expect(container.querySelector('fieldset')?.getAttribute('data-bedrock-base')).toBe(
      '/components',
    );
    expect(container.querySelector('[data-pointer="/msm:light"]')?.textContent).toContain(
      'Changed.',
    );
  });

  it('says nothing without notes (a Java mod)', () => {
    const { container } = render(<SchemaForm node={NODE} value={DATA} onChange={vi.fn()} />);
    expect(container.textContent).not.toContain('Bedrock');
    expect(container.querySelector('[data-bedrock-base]')).toBeNull();
  });
});

// The editor and Things to fix ----------------------------------------------------------------

function element(id: string, data: Json = DATA, kind = 'msm:block'): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data,
    meta: { createdAt: '2026-12-17T00:00:00.000Z' },
  };
}

function project(elements: Element[], edition?: string): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements, assets: [] }],
    targets: ['mc-26.4'],
    plugins: [],
    settings: edition === undefined ? {} : { 'msm.edition': edition },
  };
}

function session(current: Project) {
  return {
    snapshot: { project: current as Project | null, dirty: false },
    subscribe: () => () => undefined,
    target: { id: 'mc-26.4' },
    availableTargets: [],
    registry: { get: () => undefined },
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
    renameElement: vi.fn(() => ({ renamed: true })),
  };
}

function readyPlan(plan: BedrockProjectPlan): BedrockPlanState {
  return {
    kind: 'ready',
    plan,
    byElement: new Map(plan.elements.map((one) => [`${one.kind}|${one.id}`, one])),
    ms: 1,
    stale: false,
  };
}

const LAMP = 'ruby:gems/lamp';
const PLAN: BedrockProjectPlan = {
  counts: { goes: 0, changes: 1, leftOut: 0, carried: 0 },
  elements: [
    {
      id: LAMP,
      kind: 'msm:block',
      bedrockId: 'ruby:gems_lamp',
      status: 'changes',
      lines: [
        {
          part: 'its ageing',
          reason: 'no-component',
          words: 'Bedrock has no setting that does this.',
          at: '/components/msm:weathering',
        },
        {
          part: 'what its blocks hold',
          reason: 'block-state',
          words: 'Bedrock does not get this setting of the block.',
        },
        {
          part: 'its name on Bedrock',
          reason: 'identifier-changed',
          words: 'Bedrock names take no "/", so each becomes _.',
          section: 'name',
        },
      ],
    },
  ],
  identifiers: [],
  others: [],
  bedrockVersion: '1.90.0',
  notes: [],
  ms: 1,
};

function openIn(current: Project): void {
  useUiStore.setState({
    snapshot: {
      root: '/ruby',
      project: current,
      dirty: false,
      canUndo: false,
      canRedo: false,
      undoLabel: undefined,
      redoLabel: undefined,
      problems: [],
    },
  });
}

describe('the editor in a mod made for Bedrock', () => {
  it('says the parts with no field on the screen at the Studio’s head, and the name at Name', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp], 'bedrock');
    openIn(mod);
    const fake = session(mod);
    setPlan(readyPlan(PLAN));
    render(
      <EditorArea
        element={lamp}
        onApply={vi.fn()}
        form={<p>A Studio of its own controls.</p>}
        bedrock={fake}
      />,
    );
    const head = await screen.findByTestId('bedrock-head-notes');
    const lines = within(head)
      .getAllByTestId('bedrock-head-note')
      .map((line) => line.textContent);
    expect(lines).toEqual([
      'Bedrock leaves out what its blocks hold: Bedrock does not get this setting of the block.',
      'Bedrock leaves out its ageing: Bedrock has no setting that does this.',
    ]);
    const name = await screen.findByTestId('bedrock-name-notes');
    expect(within(name).getByTestId('bedrock-name-note').textContent).toBe(
      'Bedrock changes this: Bedrock names take no "/", so each becomes _.',
    );
    fireEvent.click(within(name).getByTestId('bedrock-name-fix'));
    expect(fake.renameElement).toHaveBeenCalledTimes(1);
    expect(fake.renameElement).toHaveBeenCalledWith(LAMP, 'ruby:gems_lamp', { kind: 'msm:block' });
  });

  it('says a section’s note once at that section’s head, or at the Studio’s head without it', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp], 'bedrock');
    openIn(mod);
    const first = PLAN.elements[0];
    if (first === undefined) throw new Error('no element');
    setPlan(
      readyPlan({
        ...PLAN,
        elements: [
          {
            ...first,
            lines: [
              { part: 'its looks', reason: 'no-twin', words: 'No looks.', section: 'block-looks' },
              {
                part: 'its sounds',
                reason: 'no-twin',
                words: 'No sounds.',
                section: 'block-sounds',
              },
            ],
          },
        ],
      }),
    );
    render(
      <EditorArea
        element={lamp}
        onApply={vi.fn()}
        form={
          <Section title="Looks" testId="block-looks">
            <p>The looks.</p>
          </Section>
        }
        bedrock={session(mod)}
      />,
    );
    const note = await screen.findByTestId('bedrock-section-block-looks');
    expect(note.textContent).toBe('Bedrock leaves this out: No looks.');
    // At the section's head: after its title, before its body.
    const looks = screen.getByTestId('block-looks');
    const children = [...looks.children];
    expect(children[0]?.tagName).toBe('H3');
    expect(children.indexOf(note.parentElement as HTMLElement)).toBeLessThan(
      children.findIndex((child) => child.textContent?.includes('The looks.')),
    );
    expect(screen.getAllByText('Bedrock leaves this out: No looks.')).toHaveLength(1);
    // A section not on the screen says it at the Studio's head.
    expect(screen.getAllByTestId('bedrock-head-note').map((line) => line.textContent)).toEqual([
      'Bedrock leaves this out: No sounds.',
    ]);
  });

  it('drops a note from the head once its field is on the screen', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp], 'bedrock');
    openIn(mod);
    setPlan(readyPlan(PLAN));
    render(
      <EditorArea
        element={lamp}
        onApply={vi.fn()}
        form={<SchemaForm node={NODE} value={lamp.data} onChange={vi.fn()} />}
        bedrock={session(mod)}
      />,
    );
    await waitFor(() =>
      expect(
        document.querySelector('[data-pointer="/components/msm:weathering"]')?.textContent,
      ).toContain('Bedrock leaves this out: Bedrock has no setting that does this.'),
    );
    const lines = screen.getAllByTestId('bedrock-head-note').map((line) => line.textContent);
    expect(lines).toEqual([
      'Bedrock leaves out what its blocks hold: Bedrock does not get this setting of the block.',
    ]);
  });

  it('keeps the Bedrock name field to Bedrock’s rules as the user types', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp], 'bedrock');
    openIn(mod);
    const fake = session(mod);
    setPlan(readyPlan(PLAN));
    render(<EditorArea element={lamp} onApply={vi.fn()} form={<p>x</p>} bedrock={fake} />);
    const input = (await screen.findByTestId('bedrock-name-input')) as HTMLInputElement;
    expect(input.value).toBe('ruby:gems_lamp');
    fireEvent.change(input, { target: { value: 'ruby:Big-Lamp.2' } });
    expect(input.value).toBe('ruby:big_lamp_2');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(fake.renameElement).toHaveBeenCalledWith(LAMP, 'ruby:big_lamp_2', { kind: 'msm:block' });
  });

  it('follows the plan: the name note goes once the name keeps the rule', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp], 'both');
    openIn(mod);
    setPlan(readyPlan(PLAN));
    render(<EditorArea element={lamp} onApply={vi.fn()} form={<p>x</p>} bedrock={session(mod)} />);
    await screen.findByTestId('bedrock-name-notes');
    const first = PLAN.elements[0];
    if (first === undefined) throw new Error('no element');
    act(() =>
      setPlan(
        readyPlan({
          ...PLAN,
          elements: [{ ...first, lines: first.lines.filter((line) => line.section !== 'name') }],
        }),
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('bedrock-name-notes')).toBeNull());
    expect(screen.getByTestId('bedrock-head-notes')).toBeTruthy();
  });

  it('says nothing in a Java mod, even with the session', async () => {
    const lamp = element(LAMP);
    const mod = project([lamp]);
    openIn(mod);
    setPlan(readyPlan(PLAN));
    render(
      <EditorArea
        element={lamp}
        onApply={vi.fn()}
        form={<SchemaForm node={NODE} value={lamp.data} onChange={vi.fn()} />}
        bedrock={session(mod)}
      />,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId('bedrock-head-notes')).toBeNull();
    expect(screen.queryByTestId('bedrock-name-notes')).toBeNull();
    expect(document.body.textContent).not.toContain('Bedrock');
  });
});

describe('Things to fix in a mod made for Bedrock', () => {
  function renderThings(current: Project, onShow = vi.fn()) {
    const fake = session(current);
    render(<ThingsToFix project={current} problems={[]} onShow={onShow} bedrock={fake} />);
    return { fake, onShow };
  }

  it('lists a warning a part with Show me, and the name as an error with Fix it', async () => {
    const lamp = element(LAMP);
    setPlan(readyPlan(PLAN));
    const { fake, onShow } = renderThings(project([lamp], 'bedrock'));
    await screen.findByText('Things to fix (3)');
    const rows = screen.getAllByTestId(/^things-to-fix-\d+$/);
    expect(rows.map((row) => row.getAttribute('data-code'))).toEqual([
      'bedrock.left-out',
      'bedrock.left-out',
      'bedrock.identifier',
    ]);
    expect(screen.getByTestId('things-to-fix-0-text').textContent).toBe(
      'Lamp: Bedrock leaves out its ageing. Bedrock has no setting that does this.',
    );
    fireEvent.click(screen.getByTestId('things-to-fix-0-show'));
    const shown = onShow.mock.calls[0]?.[0] as Problem;
    expect(shown).toMatchObject({
      code: 'bedrock.left-out',
      elementId: LAMP,
      elementKind: 'msm:block',
      path: '/components/msm:weathering',
    });
    expect(screen.getByTestId('things-to-fix-2-text').textContent).toBe(
      'The name of Lamp does not keep to Bedrock\'s rules: Bedrock names take no "/", so each becomes _.',
    );
    expect(screen.queryByTestId('things-to-fix-0-fix')).toBeNull();
    fireEvent.click(screen.getByTestId('things-to-fix-2-fix'));
    expect(fake.renameElement).toHaveBeenCalledTimes(1);
    expect(fake.renameElement).toHaveBeenCalledWith(LAMP, 'ruby:gems_lamp', { kind: 'msm:block' });
  });

  it('lists nothing and loads nothing in a Java mod', async () => {
    setPlan(readyPlan(PLAN));
    renderThings(project([element(LAMP)]));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.getByTestId('things-to-fix-none')).toBeTruthy();
    expect(screen.queryByText(/Bedrock/)).toBeNull();
  });
});
