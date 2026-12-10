// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B1199 (ADR 0148 D1, ADR 0130 D4): the Script and Function Studios stay their editors, and only
 * their frames are swept: titles, help lines, buttons, summary lines and empty states read in
 * plain words over the library's scripts and functions with More options closed (`plain-sweep.ts`;
 * the code is the user's own text and is left out). With More options open the script's id is
 * there; the summary's raw names are in the code itself.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  CommandStack,
  commands,
  type Element,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import { dataPackKinds } from '@msm/plugin-datapack';
import scriptingPlugin, { SCRIPT_KIND } from '@msm/plugin-scripting';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../forms/schemas';
import { EXAMPLES, exampleProject, leaksIn } from '../plain-sweep';
import { schemaState } from './blocks-items/harness';

const FUNCTION_KIND = 'minecraft:function';
const KINDS: ElementKind[] = [
  ...(scriptingPlugin.contributes.elementKinds ?? []),
  ...dataPackKinds,
];
const kindOf = (id: string): ElementKind | undefined => KINDS.find((entry) => entry.id === id);

/** Every element of `kind` in the library's examples: the example's folder and the id. */
function examplesOf(kind: string): { folder: string; id: string }[] {
  const out: { folder: string; id: string }[] = [];
  const visit = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!statSync(path).isDirectory()) continue;
      if (name !== 'content') {
        visit(path);
        continue;
      }
      const folder = relative(EXAMPLES, dir).split(sep).join('/');
      for (const namespace of exampleProject(folder).namespaces) {
        for (const element of namespace.elements) {
          if (element.kind === kind) out.push({ folder, id: element.id });
        }
      }
    }
  };
  visit(EXAMPLES);
  return out.sort((a, b) => `${a.folder} ${a.id}`.localeCompare(`${b.folder} ${b.id}`));
}

const SCRIPTS = examplesOf(SCRIPT_KIND);
const FUNCTIONS = examplesOf(FUNCTION_KIND);
const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;

beforeAll(async () => {
  window.msmMoreOptionsOpen = false;
  schema = schemaState(bundle, await schemaIndex());
});
beforeEach(() => {
  globalThis.localStorage?.clear();
  window.msmNoMonaco = true;
});
afterEach(() => {
  cleanup();
  delete window.msmNoMonaco;
});
afterAll(() => {
  window.msmMoreOptionsOpen = true;
});

function Harness(props: { stack: CommandStack; id: ResourceLocation; kind: string }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === props.id && entry.kind === props.kind);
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

async function renderEditor(project: Project, id: string, kind: string, testId: string) {
  const view = render(
    <Harness stack={new CommandStack(project)} id={id as ResourceLocation} kind={kind} />,
  );
  await waitFor(() => expect(view.getByTestId(testId)).toBeTruthy(), { timeout: 4000 });
  return view;
}

/**
 * The frame only: the code the user typed (the editor's text) is left out of the sweep, and so is
 * the box for a macro function's values, which takes command text too (its example reads
 * `{n:7,item:"emerald"}`).
 */
function frameLeaks(root: HTMLElement): string[] {
  for (const editor of root.querySelectorAll(
    'textarea, .monaco-editor, [data-testid="function-run-values"]',
  )) {
    editor.remove();
  }
  return leaksIn(root);
}

function projectOf(...elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

describe('the Script Studio frame (B1199)', () => {
  it('finds the library scripts', () => {
    expect(SCRIPTS.length).toBeGreaterThanOrEqual(5);
  });

  it.each(SCRIPTS)('$folder $id: the frame is plain', async ({ folder, id }) => {
    const view = await renderEditor(exampleProject(folder), id, SCRIPT_KIND, 'script-studio');
    expect(frameLeaks(view.container)).toEqual([]);
  });

  it('keeps an empty script plain', async () => {
    const empty: Element = {
      id: 'demo:empty_script' as ResourceLocation,
      kind: SCRIPT_KIND,
      formatVersion: 1,
      meta: { createdAt: '2026-12-10T00:00:00.000Z' },
      data: { lines: [] },
    };
    const view = await renderEditor(projectOf(empty), empty.id, SCRIPT_KIND, 'script-studio');
    expect(view.getByTestId('script-summary').textContent).toContain('no events');
    expect(frameLeaks(view.container)).toEqual([]);
  });

  it('says the summary in words and keeps the id and the typings file under More options', async () => {
    const script: Element = {
      id: 'demo:glow' as ResourceLocation,
      kind: SCRIPT_KIND,
      formatVersion: 1,
      meta: { createdAt: '2026-12-10T00:00:00.000Z' },
      data: {
        lines: [
          'msm.events.on("block.interact", (e) => {});',
          'msm.actions.define("demo:glow_up", (e) => {});',
        ],
      },
    };
    const view = await renderEditor(projectOf(script), script.id, SCRIPT_KIND, 'script-studio');
    expect(view.queryByTestId('script-id')).toBeNull();
    expect(view.getByTestId('script-name').textContent).toBe('Glow');
    expect(view.getByTestId('script-summary-event').textContent).toContain('Block interact');
    expect(view.getByTestId('script-summary-handler').textContent).toContain('Glow up');
    for (const button of view.container.querySelectorAll(
      '[data-testid^="more-options-"][aria-expanded="false"]',
    )) {
      fireEvent.click(button);
    }
    expect(view.getByTestId('script-id').textContent).toBe('demo:glow');
    expect(view.getByTestId('script-typings-note').textContent).toContain('msm-runtime.d.ts');
  });
});

describe('the Function Studio frame (B1199)', () => {
  it('finds the library functions', () => {
    expect(FUNCTIONS.length).toBeGreaterThanOrEqual(10);
  });

  it.each(FUNCTIONS)('$folder $id: the frame is plain', async ({ folder, id }) => {
    const view = await renderEditor(exampleProject(folder), id, FUNCTION_KIND, 'function-editor');
    // What Try it runs is read by a module loaded on first use: the sweep waits for it.
    await waitFor(() => expect(view.getByTestId('function-run-bar')).toBeTruthy(), {
      timeout: 4000,
    });
    expect(frameLeaks(view.container)).toEqual([]);
  });

  it('keeps an empty function plain', async () => {
    const empty: Element = {
      id: 'demo:empty_function' as ResourceLocation,
      kind: FUNCTION_KIND,
      formatVersion: 1,
      meta: { createdAt: '2026-12-10T00:00:00.000Z' },
      data: { lines: [] },
    };
    const view = await renderEditor(projectOf(empty), empty.id, FUNCTION_KIND, 'function-editor');
    await waitFor(() => expect(view.getByTestId('function-run-bar')).toBeTruthy(), {
      timeout: 4000,
    });
    expect(view.getByTestId('function-run-summary').textContent).toBe('No commands yet.');
    expect(frameLeaks(view.container)).toEqual([]);
  });
});
