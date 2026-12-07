/// <reference types="node" />
/**
 * Test helper for the Screen Studio (B1010): an `ElementForm` over a real `CommandStack` (each
 * edit one undo step) for a screen, with blocks that open it and session problems passed in as the
 * validators would report them.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Problem,
  type ResourceLocation,
} from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { render, screen } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { vi } from 'vitest';
import { ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { element } from '../fixtures';
import { LAZY_CHUNK_TIMEOUT_MS } from '../lazy-chunks';
import { kindOf, projectOf } from '../studios/blocks-items/harness';

export const bundle = builtInTargets[0] as (typeof builtInTargets)[number];

export const SCREEN_ID = 'demo:iron_crate_screen' as ResourceLocation;

/** The kind's default: a 9 by 3 crate on vanilla's shulker box picture. */
export function crateScreen(id: ResourceLocation = SCREEN_ID): Element {
  return element(id, 'msm:screen', structuredClone(kindOf('msm:screen').defaultData) as Json);
}

/** A furnace's screen: input, fuel and result, with the furnace's two bars. */
export function furnaceScreen(id: ResourceLocation = SCREEN_ID): Element {
  return element(id, 'msm:screen', {
    format: 1,
    size: { width: 176, height: 166 },
    background: 'minecraft:gui/container/furnace',
    slots: [
      { role: 'input', index: 0, x: 56, y: 17 },
      { role: 'fuel', index: 1, x: 56, y: 53 },
      { role: 'output', index: 2, x: 116, y: 35 },
    ],
    bars: [
      { source: 'progress', x: 79, y: 34, picture: 'minecraft:container/furnace/burn_progress' },
      { source: 'fuel', x: 56, y: 36, picture: 'minecraft:container/furnace/lit_progress' },
    ],
  });
}

/** A block whose container (or machine) opens screen `screen`. */
export function blockOpening(
  id: string,
  screen: string,
  part: 'container' | 'machine',
  extra: Record<string, Json> = {},
): Element {
  const component: Record<string, Json> =
    part === 'container' ? { rows: 3, screen } : { screen, ...extra };
  return element(id as ResourceLocation, 'msm:block', {
    display_name: part === 'container' ? 'Iron crate' : 'Ore press',
    components: { [part === 'container' ? 'msm:container' : 'msm:machine']: component },
  });
}

function Harness(props: {
  stack: CommandStack;
  id: ResourceLocation;
  schema: SchemaContextState;
  problems: readonly Problem[];
}) {
  const { stack, id, schema } = props;
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => stack.subscribe(() => rerender()), [stack]);
  const subject = stack.state.namespaces[0]?.elements.find((entry) => entry.id === id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={props.problems}
      schema={schema}
      onChange={(pointer, value, options) =>
        stack.execute(commands.setElementValue(id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

/** Renders the screen `subject` (with `others` in the project) and waits for the Studio. */
export async function openScreenStudio(
  subject: Element,
  schema: SchemaContextState,
  options: { others?: Element[]; problems?: readonly Problem[] } = {},
): Promise<{ stack: CommandStack; data: () => Json }> {
  const stack = new CommandStack(projectOf(subject, ...(options.others ?? [])));
  render(
    <Harness stack={stack} id={subject.id} schema={schema} problems={options.problems ?? []} />,
  );
  await screen.findByTestId('screen-studio', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
  const data = (): Json =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === subject.id)?.data ?? null;
  return { stack, data };
}
