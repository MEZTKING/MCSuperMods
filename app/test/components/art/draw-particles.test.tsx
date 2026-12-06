// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Particle Studio's Draw it for me (B950): Blockloom draws particles since core 1.17.0, so
 * the Pictures section has the button again in place of "Blockloom can't draw this yet." (ADR
 * 0141 D5, B963), and the picked drawing is written as the particle's four frames in one undo
 * step, as a split strip is.
 */
import type { ResourceLocation } from '@msm/core';
import { readArtNote } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../src/renderer/src/studios/blocks-items/host';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { element } from '../fixtures';
import { schemaIndex } from '../forms/schemas';
import { renderOnStack, schemaState } from '../studios/blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
});
afterEach(cleanup);

const ID = 'demo:spark' as ResourceLocation;

describe('Draw it for me in the Particle Studio', () => {
  it('draws the four frames and writes them in one step', async () => {
    const applyChanges = vi.fn<NonNullable<BlocksItemsStudioHost['applyChanges']>>(
      async () => undefined,
    );
    const host: BlocksItemsStudioHost = {
      thumbnail: async () => new Uint8Array(),
      revision: 0,
      paintTexture: () => undefined,
      applyChanges,
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <BlocksItemsStudioHostContext.Provider value={host}>
        {children}
      </BlocksItemsStudioHostContext.Provider>
    );
    renderOnStack(
      element(ID, 'msm:particle', { format: 1, textures: ['minecraft:glow'] }),
      schema,
      {
        wrapper,
      },
    );
    const button = await screen.findByTestId('particle-draw');
    expect(button.textContent).toBe('Draw it for me');
    expect(screen.queryByTestId('particle-draw-cant')).toBeNull();
    expect(screen.getByTestId('particle-new-picture').textContent).toBe('New picture');
    fireEvent.click(button);
    await screen.findByTestId('draw-dialog');
    // The guess from the particle's name comes first.
    expect(screen.getByTestId('draw-option-particle_spark').getAttribute('aria-selected')).toBe(
      'true',
    );
    fireEvent.click(screen.getByTestId('draw-use'));
    await waitFor(() => expect(applyChanges).toHaveBeenCalledTimes(1));
    const [items, label] = applyChanges.mock.calls[0] ?? [];
    expect(label).toBe('Draw the frames');
    const assets = (items ?? []).flatMap((item) =>
      'asset' in item && item.asset ? [item.asset] : [],
    );
    expect(assets.map((asset) => asset.path)).toEqual(
      [0, 1, 2, 3].map((n) => `textures/particle/spark_${n}.png`),
    );
    for (const asset of assets) expect(readArtNote(asset.bytes)?.engine).toBe('blockloom');
  });
});
