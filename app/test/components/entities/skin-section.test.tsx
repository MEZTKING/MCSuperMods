// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Mob Studio's skin buttons (B496, ADR 0092 D10 (c), plan limit A4; Draw a skin removed by
 * ADR 0141 D5, B963, and back as Blockloom's `generateSkin` in B955): Draw paints a coat on the
 * model's own boxes in the one Draw dialog; Make a skin with AI on the model's own boxes, written as a new
 * texture the mob then names in one undo step; per-face models and mobs without a model greyed
 * out with the reason. Rendered through the real Entity Studio on a command stack.
 */
import type { CommandStack, Element, Json, ResourceLocation } from '@msm/core';
import { boxesOfGeoModel, pngTextEntries, readBlockloomNote } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  type ChangeAsset,
  type ChangeItem,
  planChangeItems,
} from '../../../src/renderer/src/changeset/changeset';
import {
  AiPicturesContext,
  type AiPicturesHost,
} from '../../../src/renderer/src/components/ai-pictures/ai-pictures-host';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../src/renderer/src/studios/blocks-items/host';
import {
  geometryTextureSize,
  PER_FACE_MODEL,
  skinPlan,
} from '../../../src/renderer/src/studios/entities/SkinSection';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { fakeHost, fakePictures, testCodec } from '../ai-pictures-fake';
import { element } from '../fixtures';
import { schemaIndex } from '../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { projectOf, renderOnStack, schemaState } from '../studios/blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  // MSM's reference for the AI window is a lazy chunk: loaded once here, so no wait below races
  // Vitest transforming it, which took over findBy's one-second default when the whole suite ran
  // at once.
  await preloadChunks(() => import('../../../src/renderer/src/components/ai-pictures/reference'));
}, PRELOAD_TIMEOUT_MS);

/** Waits for what follows a click that draws or makes pictures (real work, slow under load). */
const WORK = { timeout: LAZY_CHUNK_TIMEOUT_MS };
afterEach(() => {
  cleanup();
});

const MOB = 'demo:golem' as ResourceLocation;
const MODEL = 'demo:entity/golem' as ResourceLocation;

/** A two-bone box-UV creature on a 64 by 32 texture. */
const BOX_GEOMETRY: Json = {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: { identifier: 'geometry.golem', texture_width: 64, texture_height: 32 },
      bones: [
        {
          name: 'body',
          pivot: [0, 0, 0],
          cubes: [{ origin: [-4, 0, -3], size: [8, 6, 6], uv: [0, 12] }],
        },
        {
          name: 'head',
          pivot: [0, 6, 0],
          cubes: [{ origin: [-3, 6, -3], size: [6, 6, 6], uv: [0, 0] }],
        },
      ],
    },
  ],
};

/** The same creature with its head mapped face by face. */
const PER_FACE_GEOMETRY: Json = {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: { identifier: 'geometry.golem', texture_width: 16, texture_height: 16 },
      bones: [
        {
          name: 'head',
          cubes: [
            {
              origin: [0, 0, 0],
              size: [4, 4, 4],
              uv: { north: { uv: [0, 0], uv_size: [4, 4] } },
            },
          ],
        },
      ],
    },
  ],
};

function mob(model: string, texture = ''): Element {
  return element(MOB, 'msm:entity', {
    format: 1,
    components: { 'msm:animated_model': { model, animations: '', texture } },
  });
}

interface Call {
  items: readonly ChangeItem[];
  label: string;
  writes: readonly ChangeAsset[];
}

/** The Entity Studio with a host whose `applyChanges` applies one command per call. */
function renderMob(subject: Element, geometry: Json | null, ai: AiPicturesHost | null = null) {
  const calls: Call[] = [];
  let current: CommandStack | undefined;
  const host: BlocksItemsStudioHost = {
    thumbnail: async () => new Uint8Array(),
    revision: 0,
    paintTexture: () => undefined,
    applyChanges: async (items, label, writes) => {
      const stack = current as CommandStack;
      const plan = planChangeItems(stack.state, items);
      if (plan.skipped.length > 0) throw new Error('The project changed meanwhile.');
      calls.push({ items, label, writes });
      stack.execute({
        id: 'test.apply',
        label,
        apply(draft) {
          for (const part of plan.commands) part.apply(draft);
        },
      });
    },
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AiPicturesContext.Provider value={ai}>
      <BlocksItemsStudioHostContext.Provider value={host}>
        {children}
      </BlocksItemsStudioHostContext.Provider>
    </AiPicturesContext.Provider>
  );
  const others = geometry === null ? [] : [element(MODEL, 'msm:geo_model', geometry)];
  const rendered = renderOnStack(subject, schema, { wrapper, others });
  current = rendered.stack;
  return { ...rendered, calls };
}

const textureOf = (data: Json): Json | undefined =>
  (data as { components?: { 'msm:animated_model'?: { texture?: Json } } }).components?.[
    'msm:animated_model'
  ]?.texture;

const boxes = () => boxesOfGeoModel(BOX_GEOMETRY as Parameters<typeof boxesOfGeoModel>[0]) ?? [];

describe('Draw a skin (B955)', () => {
  it('offers Draw beside Make it with AI, with no sentence in its place', () => {
    renderMob(mob(MODEL), BOX_GEOMETRY, fakeHost(fakePictures()));
    const draw = screen.getByTestId('entity-draw-skin') as HTMLButtonElement;
    expect(draw.disabled).toBe(false);
    expect(screen.queryByTestId('entity-draw-skin-cant')).toBeNull();
    expect(screen.queryByTestId('entity-skin-cant-draw')).toBeNull();
    expect(screen.getByTestId('entity-ai-skin').textContent).toBe('Make it with AI');
  });

  it('paints a coat on the model’s own boxes and names the texture in one undo step', async () => {
    const { stack, data, calls } = renderMob(mob(MODEL), BOX_GEOMETRY);
    fireEvent.click(screen.getByTestId('entity-draw-skin'));
    await screen.findByTestId('draw-dialog', undefined, WORK);
    expect(screen.getByTestId('draw-option-mob_skin').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('draw-use'));
    await waitFor(() => expect(calls).toHaveLength(1), WORK);
    expect(calls[0]?.label).toBe('Draw textures/entity/golem.png');
    const asset = calls[0]?.items.find((item) => item.op === 'asset')?.asset;
    const bytes = asset?.bytes ?? new Uint8Array(33);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([64, 32]);
    // Blockloom's skin, with the note that draws it again (its pixels: the library's tests).
    expect(readBlockloomNote(pngTextEntries(bytes).blockloom ?? '')).toMatchObject({
      kind: 'skin',
    });
    expect(textureOf(data())).toBe('demo:entity/golem');
    stack.undo();
    expect(textureOf(data())).toBe('');
  });

  it('lays a skin on the model’s own boxes at its texture size', () => {
    const subject = mob(MODEL);
    const project = projectOf(subject, element(MODEL, 'msm:geo_model', BOX_GEOMETRY));
    expect(skinPlan(project, subject)).toEqual({ ok: true, boxes: boxes(), width: 64, height: 32 });
  });

  it('is greyed out with the limit’s words for a per-face model', () => {
    renderMob(mob(MODEL), PER_FACE_GEOMETRY);
    expect((screen.getByTestId('entity-draw-skin') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('entity-draw-skin-note').textContent).toBe(PER_FACE_MODEL);
    expect(PER_FACE_MODEL).toBe("This model's faces are mapped one by one");
  });

  it('is greyed out without a model, or with one outside the project', () => {
    renderMob(mob(''), null);
    expect((screen.getByTestId('entity-draw-skin') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('entity-draw-skin-note').textContent).toBe('Choose a model first.');
    const project = projectOf(mob('demo:entity/missing'));
    expect(skinPlan(project, mob('demo:entity/missing'))).toEqual({
      ok: false,
      reason: 'The model is not part of this project.',
    });
  });

  it('is not shown without a host that can write', () => {
    renderOnStack(mob(MODEL), schema, { others: [element(MODEL, 'msm:geo_model', BOX_GEOMETRY)] });
    expect(screen.queryByTestId('entity-draw-skin')).toBeNull();
  });
});

describe('geometryTextureSize', () => {
  it('reads the declared size, the old form and the 64 by 64 default', () => {
    expect(geometryTextureSize(BOX_GEOMETRY)).toEqual({ width: 64, height: 32 });
    expect(
      geometryTextureSize({ 'geometry.old': { texturewidth: 32, textureheight: 16, bones: [] } }),
    ).toEqual({ width: 32, height: 16 });
    expect(geometryTextureSize({})).toEqual({ width: 64, height: 64 });
  });
});

describe('Make a skin with AI (ADR 0093, 2026-11-22)', () => {
  it('lays the service’s coat on the model’s own boxes and names the texture in one undo step', async () => {
    const platform = fakePictures();
    const { stack, data, calls } = renderMob(mob(MODEL), BOX_GEOMETRY, fakeHost(platform));
    const button = screen.getByTestId('entity-ai-skin') as HTMLButtonElement;
    expect(button.textContent).toBe('Make it with AI');
    fireEvent.click(button);
    expect((await screen.findByTestId('ai-pictures-shape', undefined, WORK)).textContent).toBe(
      'Mob skin: 64 × 32, laid on the model',
    );
    await waitFor(
      () => expect(screen.getByTestId('ai-pictures-cost').textContent).toContain('$0.24'),
      WORK,
    );
    fireEvent.click(screen.getByTestId('ai-pictures-generate'));
    await screen.findByTestId('ai-pictures-result-0', undefined, WORK);
    expect(platform.requests[0]).toMatchObject({ style: 'skin', size: 16, transparent: false });
    fireEvent.click(screen.getByTestId('ai-pictures-use'));
    await waitFor(() => expect(calls).toHaveLength(1), WORK);
    expect(calls[0]?.label).toBe('Make with AI textures/entity/golem.png');
    const asset = calls[0]?.items.find((item) => item.op === 'asset')?.asset;
    const skin = await testCodec.decode(asset?.bytes ?? new Uint8Array(8));
    expect([skin.width, skin.height]).toEqual([64, 32]);
    // The head's front face (6, 6) is drawn; a pixel outside every box (63, 31) is clear.
    expect(skin.data[(6 * 64 + 6) * 4 + 3]).toBe(255);
    expect(skin.data[(31 * 64 + 63) * 4 + 3]).toBe(0);
    expect(textureOf(data())).toBe('demo:entity/golem');
    stack.undo();
    expect(textureOf(data())).toBe('');
  });

  it('is greyed out with the reason when the model maps faces one by one', () => {
    renderMob(mob(MODEL), PER_FACE_GEOMETRY, fakeHost(fakePictures()));
    expect((screen.getByTestId('entity-ai-skin') as HTMLButtonElement).disabled).toBe(true);
  });
});
