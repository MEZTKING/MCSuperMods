// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * ADR 0143's follow-up B1073, run as B1200: the Block Studio's appearance list says the
 * see-through texture warning in words (the message with the texture id kept in the section's
 * More options), and My things' cut names carry their full name as a `title`. The target sizes are
 * measured by `ui-shots` on the built app; happy-dom has no layout, so they are not checked here.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Problem,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import blocksItemsPlugin, { transparentTextureProblem } from '@msm/plugin-blocks-items';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const host = globalThis as { window?: { msmMoreOptionsOpen?: boolean } };

import { MyThings } from '../../src/renderer/src/components/home/MyThings';
import { thingCards } from '../../src/renderer/src/components/home/things';
import { ElementForm } from '../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../src/renderer/src/studios/use-schema-context';
import { element } from './fixtures';
import { schemaIndex } from './forms/schemas';
import { expectPlain } from './plain-sweep';
import { projectOf, schemaState } from './studios/blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;

beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
});
afterEach(() => {
  cleanup();
  if (host.window !== undefined) host.window.msmMoreOptionsOpen = true;
});

/** The default view: every More options closed. */
function closeMoreOptions(): void {
  if (host.window !== undefined) host.window.msmMoreOptionsOpen = false;
}

const BLOCK_ID = 'demo:curio_block' as ResourceLocation;

function blockElement(): Element {
  return element(BLOCK_ID, 'msm:block', {
    display_name: 'Curio block',
    model: 'demo:block/curio_block',
  });
}

function renderBlock(problems: readonly Problem[]) {
  const subject = blockElement();
  const stack = new CommandStack(projectOf(subject));
  const kind = blocksItemsPlugin.contributes.elementKinds?.find(
    (entry) => entry.id === 'msm:block',
  );
  if (kind === undefined) throw new Error('No msm:block kind.');
  render(
    <ElementForm
      project={stack.state}
      element={subject}
      kind={kind}
      problems={problems}
      schema={schema}
      onChange={(pointer, value, options) =>
        stack.execute(commands.setElementValue(BLOCK_ID, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />,
  );
}

describe('the Block Studio appearance warning', () => {
  it('says a see-through texture in words in the default view', async () => {
    closeMoreOptions();
    const problem = transparentTextureProblem(BLOCK_ID, 'demo:block/curio_block');
    renderBlock([problem]);
    const appearance = screen.getByTestId('block-appearance');
    expect(await within(appearance).findByText(/Curio block has see-through parts/)).toBeTruthy();
    expect(screen.queryByTestId('block-texture-warning-detail')).toBeNull();
    expectPlain(screen.getByTestId('block-appearance'));
  });

  it("keeps the warning's own message, with the texture's id, in More options", async () => {
    const problem = transparentTextureProblem(BLOCK_ID, 'demo:block/curio_block');
    renderBlock([problem]);
    expect((await screen.findByTestId('block-texture-warning-detail')).textContent).toBe(
      problem.message,
    );
  });

  it('shows the warning once, not again in the plain problem list', async () => {
    const problem = transparentTextureProblem(BLOCK_ID, 'demo:block/curio_block');
    renderBlock([problem]);
    const appearance = screen.getByTestId('block-appearance');
    expect(await within(appearance).findAllByText(/see-through parts/)).toHaveLength(1);
    expect(within(appearance).getAllByText(/has transparent pixels/)).toHaveLength(1);
  });

  it('keeps every other model problem as it was', async () => {
    const other: Problem = {
      severity: 'error',
      code: 'demo.other',
      elementId: BLOCK_ID,
      path: '/model',
      message: 'The model is missing.',
    };
    renderBlock([other]);
    expect(
      await within(screen.getByTestId('block-appearance')).findByText('The model is missing.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('block-texture-warning-detail')).toBeNull();
  });
});

describe("My things' names", () => {
  it('carry their full name as a title, for a name cut by the card', () => {
    const project: Project = projectOf(
      element('demo:stripped_maple_wood' as ResourceLocation, 'msm:block', {
        display_name: 'Stripped Maple Wood',
      }),
    );
    render(
      <MyThings
        project={project}
        cards={thingCards(project, {})}
        texturesFolder="textures"
        onOpen={vi.fn()}
        onRename={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const name = within(screen.getByTestId('my-things')).getByText('Stripped Maple Wood');
    expect(name.className).toContain('truncate');
    expect(name.getAttribute('title')).toBe('Stripped Maple Wood');
  });
});
