// @vitest-environment happy-dom
/**
 * B906: the Structure Studio's **Redstone in this building** over the command stack and 26.3's
 * facts: shown only for a building with redstone, its parts and what powers what in plain words,
 * each picker writing the block's state as one undo step, the sentences for what happens only in
 * Minecraft and for a build that works differently by place, and the default view plain.
 */
import { CommandStack, commands, type Json } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../../src/renderer/src/studios/ElementForm';
import { redstonePartsOf } from '../../../../../src/renderer/src/studios/structures/redstone-model';
import type { SchemaContextState } from '../../../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../../../forms/schemas';
import { expectPlain } from '../../../plain-sweep';
import { schemaState } from '../../blocks-items/harness';
import { kindOf } from '../harness';
import {
  bundle,
  facts,
  ID,
  leverAndLamp,
  leverRepeaterLamp,
  noRedstone,
  projectOf,
  template,
} from './builds';

let schema: SchemaContextState;

beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
});
afterEach(() => {
  cleanup();
  (window as { msmMoreOptionsOpen?: boolean }).msmMoreOptionsOpen = true;
});

function Harness(props: { stack: CommandStack }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements[0];
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(ID, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

async function setup(data: Json) {
  const stack = new CommandStack(projectOf(data));
  render(<Harness stack={stack} />);
  await screen.findByTestId('structure-studio');
  const current = () => stack.state.namespaces[0]?.elements[0]?.data as Json;
  return { stack, current };
}

const pick = (testId: string, value: string) =>
  act(() => {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
  });

describe('Redstone in this building', () => {
  it('is not shown for a building without redstone', async () => {
    await setup(noRedstone());
    await screen.findByTestId('structure-command-blocks').catch(() => null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId('structure-redstone')).toBeNull();
  });

  it('lists the parts and what powers what in plain words', async () => {
    (window as { msmMoreOptionsOpen?: boolean }).msmMoreOptionsOpen = false;
    await setup(leverRepeaterLamp(2));
    const section = await screen.findByTestId('structure-redstone');
    expect(screen.getByTestId('structure-redstone-dust').textContent).toMatch(/2 pieces/);
    const repeater = screen.getByTestId('structure-redstone-part-2-1-0');
    expect(within(repeater).getByText('A repeater')).toBeTruthy();
    const delay = screen.getByTestId('structure-redstone-part-2-1-0-delay') as HTMLSelectElement;
    expect(delay.value).toBe('2');
    expect(delay.selectedOptions[0]?.textContent).toBe('Waits 4 ticks');
    expect(
      (screen.getByTestId('structure-redstone-part-0-1-0-powered') as HTMLSelectElement).value,
    ).toBe('false');
    await vi.waitFor(() =>
      expect(screen.getByTestId('structure-redstone-links').textContent).toBe(
        'The lever at 0, 1, 0 reaches the redstone lamp at 4, 1, 0.',
      ),
    );
    expect(screen.queryByTestId('structure-redstone-place')).toBeNull();
    expectPlain(section);
  });

  it('writes each picker as one undo step', async () => {
    const { stack, current } = await setup(leverRepeaterLamp(1));
    await screen.findByTestId('structure-redstone');
    const before = JSON.stringify(current());
    await pick('structure-redstone-part-2-1-0-delay', '3');
    const repeater = redstonePartsOf(current(), facts).find((part) => part.family === 'repeater');
    expect(repeater?.state.properties.delay).toBe('3');
    expect(
      (screen.getByTestId('structure-redstone-part-2-1-0-delay') as HTMLSelectElement).value,
    ).toBe('3');
    act(() => stack.undo());
    expect(JSON.stringify(current())).toBe(before);

    await pick('structure-redstone-part-2-1-0-facing', 'east');
    expect(
      redstonePartsOf(current(), facts).find((part) => part.family === 'repeater')?.state.properties
        .facing,
    ).toBe('east');
    act(() => stack.undo());
    expect(JSON.stringify(current())).toBe(before);

    await pick('structure-redstone-part-0-1-0-powered', 'true');
    expect(
      redstonePartsOf(current(), facts).find((part) => part.family === 'lever')?.state.properties
        .powered,
    ).toBe('true');
    act(() => stack.undo());
    expect(JSON.stringify(current())).toBe(before);
  });

  it('says what happens only in Minecraft and when a build works by place', async () => {
    await setup(
      template(
        [3, 1, 1],
        [
          [0, 0, 0, 'minecraft:daylight_detector[inverted=false,power=0]'],
          [1, 0, 0, 'minecraft:comparator[facing=west,mode=compare,powered=false]'],
          [2, 0, 0, 'minecraft:note_block[instrument=harp,note=0,powered=false]'],
        ],
      ),
    );
    await screen.findByTestId('structure-redstone');
    expect(screen.getByTestId('structure-redstone-place').textContent).toMatch(
      /^Works differently by place in Minecraft/,
    );
    expect(screen.getByTestId('structure-redstone-said').textContent).toMatch(/Only in Minecraft/);
    const mode = screen.getByTestId('structure-redstone-part-1-0-0-mode') as HTMLSelectElement;
    expect([...mode.options].map((option) => option.textContent)).toContain(
      'Takes away the side signal',
    );
    expect(
      (screen.getByTestId('structure-redstone-part-0-0-0-inverted') as HTMLSelectElement)
        .selectedOptions[0]?.textContent,
    ).toBe('By day');
  });

  it('shows each part’s block state under More options', async () => {
    await setup(leverAndLamp());
    await screen.findByTestId('structure-redstone');
    expect(screen.getByTestId('structure-redstone').textContent).toContain(
      'minecraft:redstone_lamp[lit=false]',
    );
  });
});
