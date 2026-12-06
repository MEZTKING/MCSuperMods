// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Particle Studio without Draw frames (ADR 0141 D5, B963): Blockloom draws block faces only,
 * so the Pictures section says "Blockloom can't draw this yet." with the routes that remain
 * (New picture; Make it with AI and Start from a Minecraft texture when the app has them).
 */
import type { ResourceLocation } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BLOCKLOOM_CANT_DRAW } from '../../../src/renderer/src/components/art/DrawButton';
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

describe('no Draw frames in the Particle Studio', () => {
  it('says Blockloom cannot draw particles, with the routes left', async () => {
    const host: BlocksItemsStudioHost = {
      thumbnail: async () => new Uint8Array(),
      revision: 0,
      paintTexture: () => undefined,
      applyChanges: async () => undefined,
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
    const note = await screen.findByTestId('particle-cant-draw');
    expect(note.textContent).toBe(`${BLOCKLOOM_CANT_DRAW} Use New picture instead.`);
    expect(screen.queryByTestId('particle-draw-frames')).toBeNull();
    expect(screen.getByTestId('particle-new-picture').textContent).toBe('New picture');
  });

  it('has no Draw frames without a host either', async () => {
    renderOnStack(element(ID, 'msm:particle', { format: 1, textures: ['minecraft:glow'] }), schema);
    expect(await screen.findByTestId('particle-cant-draw')).toBeTruthy();
    expect(screen.queryByTestId('particle-draw-frames')).toBeNull();
  });
});
