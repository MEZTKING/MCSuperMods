// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The schema form in words (ADR 0148 D2, plan B1195): for five kinds without a Studio, over real
 * library examples (`examples/`):
 *
 * - The default view (every More options closed) is in plain words (`expectPlain`), but for the
 *   user's own text values (what a text field holds is theirs).
 * - Every field stays editable: with every More options open, each control of the expert view
 *   (the schema's keys) is there too.
 * - Inside More options the labels are the schema's keys, as before.
 *
 * And `fieldWords`, `valueWords` and `plainHelp` on their own.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fieldWords, plainHelp, valueWords } from '../../../src/renderer/src/forms/field-words';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import { DISCOVERED_STUDIOS, studioFor } from '../../../src/renderer/src/studios/studio-registry';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { exampleProject, leaksIn } from '../plain-sweep';
import { schemaState } from '../studios/blocks-items/harness';
import { ExpertView } from './expert-view';
import { schemaIndex } from './schemas';

/** One kind without a Studio, over a library example. */
interface Case {
  name: string;
  folder: string;
  id: string;
  kind: string;
  /** How many fields have a More options of their own (an id, a map key). */
  ownMore: number;
}

const CASES: readonly Case[] = [
  {
    name: 'an advancement',
    folder: 'all-kinds',
    id: 'msm_examples:adventure/far_traveller',
    kind: 'minecraft:advancement',
    ownMore: 4,
  },
  {
    name: 'a loot table',
    folder: 'all-kinds',
    id: 'msm_examples:example_sky_island_chest',
    kind: 'minecraft:loot_table',
    // The 26.4 release's schema (vanilla-mcdoc c70c29dd, B1210) makes `type` an id of the
    // `context_key_set` registry, and an id field sits inside More options.
    ownMore: 1,
  },
  {
    name: 'a damage type',
    folder: 'all-kinds',
    id: 'msm_examples:ruby_shard',
    kind: 'minecraft:damage_type',
    ownMore: 0,
  },
  {
    name: 'a font',
    folder: 'all-kinds',
    id: 'msm_examples:icons',
    kind: 'minecraft:font',
    ownMore: 0,
  },
  {
    name: 'an enchantment',
    folder: 'all-kinds',
    id: 'msm_examples:ruby_edge',
    kind: 'minecraft:enchantment',
    ownMore: 2,
  },
];

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
const KINDS = builtInPlugins.flatMap((plugin) => plugin.contributes.elementKinds ?? []);
let schema: SchemaContextState;
let project: Project;

beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  project = exampleProject('all-kinds');
});
afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = true;
});

function kindOf(id: string) {
  const kind = KINDS.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
}

function subjectOf(entry: Case): Element {
  const subject = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === entry.id);
  if (subject === undefined) throw new Error(`${entry.id} is not in examples/${entry.folder}.`);
  return subject;
}

function Harness(props: { stack: CommandStack; id: ResourceLocation }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

/** Renders the case's form, More options open or closed, and lets it settle. */
async function show(entry: Case, open: boolean): Promise<HTMLElement> {
  window.msmMoreOptionsOpen = open;
  const stack = new CommandStack(project);
  const { container } = render(<Harness stack={stack} id={entry.id as ResourceLocation} />);
  await waitFor(() => {
    expect(container.querySelector('[data-testid="schema-form"]')).not.toBeNull();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  return container;
}

/** The text the user typed: every text field's and text area's value. */
function ownValues(root: HTMLElement): Set<string> {
  const out = new Set<string>();
  for (const node of root.querySelectorAll('input, textarea')) {
    const value = (node as HTMLInputElement).value;
    if (value.trim() !== '') out.add(value.slice(0, 160));
  }
  return out;
}

/** The leaks of the default view, but for the user's own text values. */
function plainLeaks(root: HTMLElement): string[] {
  const own = ownValues(root);
  return leaksIn(root).filter((leak) => {
    const quoted = /in "(.*)"$/s.exec(leak)?.[1];
    return quoted === undefined || !own.has(quoted);
  });
}

describe('the schema form in words, kinds without a Studio', () => {
  it('has no Studio for any of the five kinds', () => {
    for (const entry of CASES) {
      const subject = subjectOf(entry);
      expect(subject.kind, entry.name).toBe(entry.kind);
      expect(studioFor(subject, kindOf(entry.kind), DISCOVERED_STUDIOS), entry.name).toBe(
        undefined,
      );
    }
  });

  for (const entry of CASES) {
    it(`shows ${entry.name} in plain words with More options closed`, async () => {
      const root = await show(entry, false);
      const form = root.querySelector('[data-testid="schema-form"]') as HTMLElement;
      expect(form.textContent?.length ?? 0).toBeGreaterThan(0);
      expect(plainLeaks(form)).toEqual([]);
      // No schema key in a header: each label is words (a capital first letter, no underscore).
      for (const header of form.querySelectorAll('[data-field-header] > span.font-medium')) {
        expect(header.textContent ?? '').not.toMatch(/_|^[a-z]/);
      }
    });

    it(`keeps every field of ${entry.name} editable`, async () => {
      // The expert view: what the form showed before the words (every label a schema key).
      window.msmMoreOptionsOpen = true;
      const stack = new CommandStack(project);
      const expert = render(
        <ExpertView>
          <Harness stack={stack} id={entry.id as ResourceLocation} />
        </ExpertView>,
      );
      await waitFor(() => {
        expect(expert.container.querySelector('[data-testid="schema-form"]')).not.toBeNull();
      });
      const before = expert.container.querySelectorAll('input, select, textarea, [role="switch"]');
      const beforeCount = [...before].filter(
        (node) => node.closest('[data-field-header]') === null,
      ).length;
      cleanup();
      // The plain view with every More options open holds at least as many value controls.
      const root = await show(entry, true);
      const after = [...root.querySelectorAll('input, select, textarea, [role="switch"]')].filter(
        (node) => node.closest('[data-field-header]') === null,
      ).length;
      expect(after).toBeGreaterThanOrEqual(beforeCount);
    });

    it(`names the controls of ${entry.name} by the schema's keys inside More options`, async () => {
      const root = await show(entry, true);
      const own = [...root.querySelectorAll('button[data-testid^="more-options-field/"]')];
      expect(own.length).toBe(entry.ownMore);
      for (const button of own) {
        const key = (button.getAttribute('data-testid') ?? '').slice('more-options-field'.length);
        const segment = (key.split('/').pop() ?? '').replace(/~1/g, '/').replace(/~0/g, '~');
        if (/^\d+$/.test(segment)) continue;
        const content = [...root.querySelectorAll('[data-testid]')].find(
          (node) => node.getAttribute('data-testid') === `more-options-field${key}-content`,
        );
        const control = content?.querySelector('input, select, textarea');
        const name = control?.getAttribute('aria-label') ?? '';
        expect(name === segment || name.startsWith(`Key ${segment} in `), `${key}: ${name}`).toBe(
          true,
        );
      }
    });
  }
});

describe('fieldWords, valueWords and plainHelp', () => {
  it('makes words from keys with the abbreviation table', () => {
    expect(fieldWords('min_inclusive')).toBe('Minimum inclusive');
    expect(fieldWords('sends_telemetry_event')).toBe('Sends telemetry event');
    expect(fieldWords('maxLevel')).toBe('Maximum level');
    expect(fieldWords('message_id')).toBe('Message ID');
    expect(fieldWords('nbt')).toBe('NBT');
    expect(fieldWords('xp')).toBe('Experience');
    expect(fieldWords('uv')).toBe('UV');
    expect(fieldWords('rgb')).toBe('RGB');
    expect(fieldWords('elements')).toBe('Parts');
    expect(fieldWords('minecraft:damage')).toBe('Damage');
  });

  it('says values in words', () => {
    expect(valueWords('when_caused_by_living_non_player')).toBe('When caused by living non player');
    expect(valueWords('minecraft:set_count')).toBe('Set count');
    expect(valueWords('#minecraft:enchantable/sharp_weapon')).toBe('Sharp weapon (a group)');
    expect(valueWords(true)).toBe('Yes');
    expect(valueWords(3)).toBe('3');
  });

  it('keeps a description as help only where it reads as words', () => {
    expect(plainHelp('How far it sits above the baseline.\n\nMore detail.')).toBe(
      'How far it sits above the baseline.',
    );
    expect(plainHelp('Defaults to minecraft:stone.')).toBe('Defaults to stone.');
    expect(plainHelp('Set `max_level` in the JSON.')).toBe(undefined);
    expect(plainHelp(undefined)).toBe(undefined);
  });
});
