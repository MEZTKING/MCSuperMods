// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The plant sections as a chunk of their own (B1077, ADR 0138 D18): the Block Studio loads
 * `PlantSection.tsx` only for the plant types, shows a loading line the first time, and then the
 * same section as before. The list of plant types is checked against `PlantSection` itself for
 * every block type, so a new plant type cannot be left without its section.
 */
import type { Element, Json, ResourceLocation } from '@msm/core';
import { BLOCK_TYPES } from '@msm/plugin-blocks-items';
import { builtInTargets } from '@msm/targets';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PlantSection } from '../../../../src/renderer/src/studios/blocks-items/PlantSection';
import { PLANT_SECTION_TYPES } from '../../../../src/renderer/src/studios/blocks-items/plant-section-lazy';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS } from '../../lazy-chunks';
import { renderOnStack, schemaState } from './harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
});
afterEach(cleanup);

const block = (data: Record<string, Json>): Element =>
  element('demo:plant' as ResourceLocation, 'msm:block', {
    format: 1,
    display_name: 'Plant',
    ...data,
  });

describe('the plant section chunk', () => {
  it('lists exactly the block types PlantSection has a section for', () => {
    for (const type of BLOCK_TYPES) {
      const shown =
        PlantSection({
          project: { format: 1, namespaces: [] } as unknown as Parameters<
            typeof PlantSection
          >[0]['project'],
          element: block({ type }),
          problems: [],
          suggest: () => [],
          set: () => undefined,
        }) !== null;
      expect({ type, shown }).toEqual({ type, shown: PLANT_SECTION_TYPES.has(type) });
    }
  });

  it('loads nothing for a block that is not a plant', () => {
    renderOnStack(block({}), schema);
    expect(screen.getByTestId('block-studio')).toBeTruthy();
    expect(screen.queryByTestId('block-plant-loading')).toBeNull();
    expect(screen.queryByTestId('block-crop')).toBeNull();
  });

  it('shows the loading line, then the same section, for a plant', async () => {
    renderOnStack(block({ type: 'crop', max_age: 7 }), schema);
    expect(screen.getByTestId('block-plant-loading').textContent).toBe(
      'Loading the plant section…',
    );
    expect(
      await screen.findByTestId('block-crop', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS }),
    ).toBeTruthy();
    expect(screen.queryByTestId('block-plant-loading')).toBeNull();
    cleanup();
    // Once loaded, a plant block shows its section at once.
    renderOnStack(block({ type: 'sapling' }), schema);
    expect(screen.getByTestId('block-sapling')).toBeTruthy();
    expect(screen.queryByTestId('block-plant-loading')).toBeNull();
  });
});
