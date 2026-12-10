// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B1199 (ADR 0148 D1, was B708): the Rule book's default view is in plain words over every
 * rules example of the library (the sweep of `plain-sweep.ts`, More options closed), and with
 * every More options open nothing was lost: each rule's key and the book's ids are there.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { CommandStack, commands, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import entitiesPlugin from '@msm/plugin-entities';
import rulesPlugin, { RULES_KIND } from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  commandChipWords,
  commandLinesIn,
  plainRuleSentence,
} from '../../../../src/renderer/src/studios/rules/command-words';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { EXAMPLES, exampleProject, leaksIn } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';

const KINDS: ElementKind[] = [
  blocksItemsPlugin,
  entitiesPlugin,
  scriptingPlugin,
  rulesPlugin,
].flatMap((plugin) => [...(plugin.contributes.elementKinds ?? [])]);
const kindOf = (id: string): ElementKind | undefined => KINDS.find((entry) => entry.id === id);

/** Every rules book of the library's examples: the example's folder and the book's id. */
function ruleBooks(): { folder: string; id: string }[] {
  const out: { folder: string; id: string }[] = [];
  const visit = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!statSync(path).isDirectory()) continue;
      if (name === 'content') {
        const folder = relative(EXAMPLES, dir).split(sep).join('/');
        for (const namespace of exampleProject(folder).namespaces) {
          for (const element of namespace.elements) {
            if (element.kind === RULES_KIND) out.push({ folder, id: element.id });
          }
        }
        continue;
      }
      visit(path);
    }
  };
  visit(EXAMPLES);
  return out.sort((a, b) => `${a.folder} ${a.id}`.localeCompare(`${b.folder} ${b.id}`));
}

const BOOKS = ruleBooks();
const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;

beforeAll(async () => {
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = false;
  schema = schemaState(bundle, await schemaIndex());
  await preloadChunks(() => import('../../../../src/renderer/src/studios/rules/RuleBookStudio'));
}, PRELOAD_TIMEOUT_MS);
afterAll(() => {
  window.msmMoreOptionsOpen = true;
});

function Harness(props: { stack: CommandStack; id: ResourceLocation }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === props.id && entry.kind === RULES_KIND);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(subject.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

async function renderBook(project: Project, id: string) {
  const view = render(<Harness stack={new CommandStack(project)} id={id as ResourceLocation} />);
  await waitFor(
    () => {
      expect(view.getByTestId('rule-book-studio')).toBeTruthy();
    },
    { timeout: 4000 },
  );
  return view;
}

/** Opens every closed More options under `root`, again until none is left closed. */
function openEveryMoreOptions(root: HTMLElement): void {
  for (let round = 0; round < 10; round += 1) {
    const closed = [
      ...root.querySelectorAll('[data-testid^="more-options-"][aria-expanded="false"]'),
    ];
    if (closed.length === 0) return;
    for (const button of closed) fireEvent.click(button);
  }
}

describe('the Rule book in plain words (B1199)', () => {
  it('finds the library rules examples', () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(10);
  });

  it.each(BOOKS)('$folder $id: the default view is plain', async ({ folder, id }) => {
    globalThis.localStorage?.clear();
    const view = await renderBook(exampleProject(folder), id);
    try {
      expect(leaksIn(view.container)).toEqual([]);
    } finally {
      view.unmount();
      cleanup();
    }
  });

  it.each(BOOKS)(
    '$folder $id: every key is there with More options open',
    async ({ folder, id }) => {
      globalThis.localStorage?.clear();
      const project = exampleProject(folder);
      const book = project.namespaces
        .flatMap((namespace) => namespace.elements)
        .find((entry) => entry.id === id && entry.kind === RULES_KIND);
      const rules = (((book?.data ?? {}) as { rules?: { key?: string }[] }).rules ?? []).map(
        (rule) => rule.key,
      );
      const view = await renderBook(project, id);
      try {
        openEveryMoreOptions(view.container);
        const text = [
          view.container.textContent ?? '',
          ...[...view.container.querySelectorAll('input')].map((input) => input.value),
        ].join(' ');
        for (const key of rules) if (key !== undefined) expect(text).toContain(key);
        for (const line of commandLinesIn(book?.data)) expect(text).toContain(line);
      } finally {
        view.unmount();
        cleanup();
      }
    },
  );

  it('keeps an empty book and a new rule plain', async () => {
    globalThis.localStorage?.clear();
    const project: Project = {
      formatVersion: 1,
      name: 'Demo',
      targets: [],
      plugins: [],
      settings: {},
      namespaces: [
        {
          name: 'demo',
          elements: [
            {
              id: 'demo:rules' as ResourceLocation,
              kind: RULES_KIND,
              formatVersion: 1,
              meta: { createdAt: '2026-12-10T00:00:00.000Z' },
              data: { format: 1, rules: [] },
            },
          ],
          assets: [],
        },
      ],
    };
    const view = await renderBook(project, 'demo:rules');
    try {
      expect(view.getByTestId('rule-book-empty').textContent).toContain('No rules yet');
      expect(leaksIn(view.container)).toEqual([]);
      fireEvent.click(view.getByTestId('rule-add'));
      await waitFor(() => expect(view.getAllByTestId('rule-card')).toHaveLength(1));
      expect(leaksIn(view.container)).toEqual([]);
    } finally {
      view.unmount();
      cleanup();
    }
  });
});

describe('a command in words (B1199)', () => {
  it('says what the command does on its chip', () => {
    expect(commandChipWords(['tp @e[type=minecraft:item,distance=..8] @s'])).toBe(
      'Moves the chosen mobs and things to whoever runs it',
    );
    expect(commandChipWords('effect give @a minecraft:slowness 6 3')).toBe(
      'Gives every player the slowness effect for 6 seconds',
    );
  });

  it("says the command in the rule's sentence and keeps the rest", () => {
    const rule = {
      do: [{ step: 'run_command', command: ['kill @e[type=minecraft:zombie]'] }],
    };
    const said = plainRuleSentence(rule, (given) => {
      const step = (given.do as { command: string[] }[])[0];
      return `When it starts, run the command "${step?.command.join('')}".`;
    });
    expect(said).toBe('When it starts, run a command that removes the chosen mobs and things.');
    expect(plainRuleSentence({ do: [] }, () => 'Unchanged.')).toBe('Unchanged.');
  });

  it('finds the commands at any depth, in order', () => {
    expect(
      commandLinesIn({
        do: [
          { step: 'run_command', command: ['say a'] },
          { step: 'repeat', do: [{ step: 'run_command', command: 'say b' }] },
          { step: 'run_command', command: [] },
        ],
      }),
    ).toEqual(['say a', 'say b']);
  });
});
