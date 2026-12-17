/**
 * Export for Bedrock's gatherer in the window (ADR 0155 D8; B1312): the sample add-on's project
 * gathered as `tools/check-bedrock-addon` gathers it (the same lowerings, the pack's metadata
 * left out), with names in words; a third-party plugin's kind sent with its sentence; a kind with
 * only a sentence, and one whose lowering fails; the pictures and sounds by path, the pack
 * picture, the record and the choices; the facts asked of main once a target. MSM's own sample
 * and made-up elements only.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import type { BedrockAddonElement } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, ElementKind, TargetFacts } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import {
  BEDROCK_LOWERING_FAILED,
  bedrockFacts,
  clearBedrockFacts,
  descriptionText,
  gatherRequest,
} from '../../../src/renderer/src/components/bedrock-export/gather';
import {
  BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT,
  type BedrockExportPlatform,
} from '../../../src/shared/bedrock-export';

/** `tools/check-bedrock-addon`'s gatherer and sample reader, as far as these tests use them. */
interface CheckTool {
  gather(
    project: unknown,
    addon: unknown,
  ): Promise<{ input: { elements: readonly BedrockAddonElement[] } }>;
  kindRegistry(): { get(kind: string): ElementKind | undefined };
  targetAddon(targetId: string): Promise<{ facts: BedrockAddonFacts; targetFacts: TargetFacts }>;
  readProject(folder: string): Promise<{
    name: string;
    elements: readonly Element[];
    assets: readonly { path: string }[];
  }>;
  SAMPLE_FOLDER: string;
}

/**
 * The check tool, loaded by its path: the app's typecheck does not reach `tools/`, which Node
 * runs as it is (its imports end in `.ts`).
 */
async function checkTool(): Promise<CheckTool> {
  const folder = new URL('../../../../tools/check-bedrock-addon/', import.meta.url);
  const [gatherModule, sampleModule] = await Promise.all([
    import(/* @vite-ignore */ new URL('gather.ts', folder).href),
    import(/* @vite-ignore */ new URL('sample.ts', folder).href),
  ]);
  return { ...gatherModule, ...sampleModule } as CheckTool;
}

function fakePlatform(facts: BedrockAddonFacts): BedrockExportPlatform & {
  facts: ReturnType<typeof vi.fn>;
} {
  const refuse = () => Promise.reject(new Error('not in this test'));
  return {
    facts: vi.fn(async () => ({ ok: true as const, facts })),
    plan: refuse,
    build: refuse,
    previewElement: refuse,
    openInMinecraft: refuse,
    showInFolder: refuse,
  };
}

function element(id: string, kind: string, data: Element['data'] = {}): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data,
    meta: {} as Element['meta'],
  };
}

describe('the gatherer', () => {
  it('gathers the sample as the check tool does, with names in words', async () => {
    clearBedrockFacts();
    const tool = await checkTool();
    const content = await tool.readProject(tool.SAMPLE_FOLDER);
    const addon = await tool.targetAddon('mc-26.3');
    const expected = await tool.gather(content, addon);
    const registry = tool.kindRegistry();
    const project: Project = {
      formatVersion: 1,
      name: content.name,
      namespaces: [
        {
          name: 'msm_sample_bedrock',
          elements: [
            ...content.elements,
            element('msm_sample_bedrock:mod', 'msm:mod'),
            element('msm_sample_bedrock:pack', 'minecraft:pack_mcmeta', {
              pack: { description: { text: 'Rubies ', extra: ['and more'] } },
            }),
          ],
          assets: content.assets
            .filter((asset) => asset.path.startsWith('assets/msm_sample_bedrock/'))
            .map((asset) => ({
              path: asset.path.slice('assets/msm_sample_bedrock/'.length),
              mediaType: 'application/octet-stream',
            })),
        },
      ],
      targets: ['mc-26.3'],
      plugins: [],
      settings: {},
    };
    const request = await gatherRequest(
      {
        project,
        target: addon.targetFacts,
        kindOf: (kind) => registry.get(kind),
        isPluginKind: () => false,
      },
      fakePlatform(addon.facts),
    );
    expect(request.elements.map(({ name: _name, ...rest }) => rest)).toEqual(
      expected.input.elements,
    );
    expect(request.elements.some((entry) => entry.element.kind === 'msm:mod')).toBe(false);
    const block = request.elements.find(
      (entry) => entry.element.id === 'msm_sample_bedrock:ruby_block',
    );
    expect(block?.name).toBe('Block of Ruby');
    expect(request.description).toBe('Rubies and more');
    expect(request.packPicture).toBe('assets/msm_sample_bedrock/pack.png');
    expect(request.assets).toContain('assets/msm_sample_bedrock/sounds/boar/grunt.ogg');
    expect(request.assets).toContain('assets/msm_sample_bedrock/textures/block/ruby_block.png');
    expect(request.assets.some((path) => path.endsWith('.mcmeta'))).toBe(false);
    expect(request.output).toBe('mcaddon');
    expect(request.record).toBeUndefined();
  });

  it('sends a plugin’s kind, a kind with only a sentence and a failed lowering with words', async () => {
    clearBedrockFacts();
    const addon = await (await checkTool()).targetAddon('mc-26.3');
    const kinds: Record<string, Partial<ElementKind>> = {
      'msm:advancement_like': { bedrockLeftOut: 'Bedrock has no such thing.' },
      'msm:broken': {
        lowerBedrock: () => {
          throw new Error('broken');
        },
      },
      'other_mod:widget': {},
    };
    const record = { uuids: {}, version: [1, 0, 4] };
    const project: Project = {
      formatVersion: 1,
      name: 'Ruby Mod',
      namespaces: [
        {
          name: 'ruby_mod',
          elements: [
            element('ruby_mod:win', 'msm:advancement_like'),
            element('ruby_mod:oops', 'msm:broken'),
            element('ruby_mod:gadget', 'other_mod:widget'),
            element('ruby_mod:odd', 'msm:unknown'),
          ],
          assets: [
            { path: 'textures/block/ruby.png', mediaType: 'image/png' },
            // A structure brought in with a Bedrock pack goes as it is (ADR 0160 D4).
            {
              path: 'kept/bedrock/behaviour/structures/ruby_mod/hut.mcstructure',
              mediaType: 'application/octet-stream',
            },
            // A file kept for a Java pack is not the add-on's.
            { path: 'kept/datapack/data/ruby_mod/odd.json', mediaType: 'application/json' },
          ],
        },
      ],
      targets: ['mc-26.3'],
      plugins: [],
      settings: { 'msm.bedrock': record },
    };
    const platform = fakePlatform(addon.facts);
    const request = await gatherRequest(
      {
        project,
        target: addon.targetFacts as TargetFacts,
        kindOf: (kind) => kinds[kind] as ElementKind | undefined,
        isPluginKind: (kind) => kind === 'other_mod:widget',
      },
      platform,
      { output: 'folders', newUuids: true, version: [2, 0, 0] },
    );
    expect(request.elements).toEqual([
      {
        element: { id: 'ruby_mod:win', kind: 'msm:advancement_like' },
        name: 'Win',
        leftOut: 'Bedrock has no such thing.',
      },
      {
        element: { id: 'ruby_mod:oops', kind: 'msm:broken' },
        name: 'Oops',
        leftOut: BEDROCK_LOWERING_FAILED,
      },
      {
        element: { id: 'ruby_mod:gadget', kind: 'other_mod:widget' },
        name: 'Gadget',
        leftOut: BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT,
      },
      { element: { id: 'ruby_mod:odd', kind: 'msm:unknown' }, name: 'Odd' },
    ]);
    expect(request.record).toEqual(record);
    expect(request).toMatchObject({ output: 'folders', newUuids: true, version: [2, 0, 0] });
    expect(request.packPicture).toBeUndefined();
    expect(request.assets).toEqual([
      'assets/ruby_mod/kept/bedrock/behaviour/structures/ruby_mod/hut.mcstructure',
      'assets/ruby_mod/textures/block/ruby.png',
    ]);
  });

  it('asks main for a target’s facts once, and again after a refusal', async () => {
    clearBedrockFacts();
    const addon = await (await checkTool()).targetAddon('mc-26.3');
    const platform = fakePlatform(addon.facts);
    await bedrockFacts(platform, 'mc-26.3');
    await bedrockFacts(platform, 'mc-26.3');
    expect(platform.facts).toHaveBeenCalledTimes(1);
    platform.facts.mockResolvedValueOnce({
      ok: false,
      code: 'no-facts',
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    });
    await expect(bedrockFacts(platform, 'mc-test')).rejects.toThrow('cannot export for Bedrock');
    await bedrockFacts(platform, 'mc-test');
    expect(platform.facts).toHaveBeenCalledTimes(3);
  });

  it('reads a styled pack description as plain text', () => {
    expect(descriptionText('Rubies')).toBe('Rubies');
    expect(descriptionText([{ text: 'Rubies' }, ' and ', { text: 'more', bold: true }])).toBe(
      'Rubies and more',
    );
    expect(descriptionText(null)).toBe('');
  });
});
