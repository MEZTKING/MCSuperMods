import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, ElementKind, Json, ResourceLocation } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  atlasKind,
  blockDefinitionKind,
  equipmentKind,
  fontKind,
  itemDefinitionKind,
  langKind,
  modelKind,
  packMcmetaKind,
  particleKind,
  postEffectKind,
  shaderKind,
  soundsKind,
  waypointStyleKind,
} from '../src/index';
import { lowerOn } from './on-target';
import { indexesFor, schemaErrors, sortedJson } from './support';

/** Set `UPDATE_GOLDENS=1` to rewrite the expected files instead of comparing. */
const UPDATE = process.env.UPDATE_GOLDENS === '1';

interface Sample {
  kind: ElementKind;
  name: string;
  id: ResourceLocation;
  data: Json;
}

const SAMPLES: Sample[] = [
  {
    kind: modelKind,
    name: 'block_model',
    id: 'example:block/ruby_ore',
    data: { parent: 'minecraft:block/cube_all', textures: { all: 'example:block/ruby_ore' } },
  },
  {
    kind: modelKind,
    name: 'item_model',
    id: 'example:item/ruby',
    data: { parent: 'minecraft:item/generated', textures: { layer0: 'example:item/ruby' } },
  },
  {
    kind: blockDefinitionKind,
    name: 'ruby_ore',
    id: 'example:ruby_ore',
    data: { variants: { '': { model: 'example:block/ruby_ore' } } },
  },
  {
    kind: itemDefinitionKind,
    name: 'ruby',
    id: 'example:ruby',
    data: { model: { type: 'model', model: 'example:item/ruby' } },
  },
  {
    kind: langKind,
    name: 'en_us',
    id: 'example:en_us',
    data: { 'block.example.ruby_ore': 'Ruby Ore', 'item.example.ruby': 'Ruby' },
  },
  {
    kind: soundsKind,
    name: 'sounds',
    id: 'example:sounds',
    data: {
      'block.ruby_ore.chime': {
        sounds: ['example:block/ruby_ore/chime1', { name: 'example:block/ruby_ore/chime2' }],
        subtitle: 'subtitles.example.block.ruby_ore.chime',
      },
    },
  },
  {
    kind: packMcmetaKind,
    name: 'pack',
    id: 'example:pack',
    data: { pack: { description: 'Example resources', pack_format: 1, supported_formats: [1, 2] } },
  },
  {
    kind: equipmentKind,
    name: 'ruby',
    id: 'example:ruby',
    data: {
      layers: {
        humanoid: [{ texture: 'example:ruby' }],
        humanoid_leggings: [{ texture: 'example:ruby' }],
      },
    },
  },
  {
    kind: particleKind,
    name: 'flame',
    id: 'minecraft:flame',
    data: { textures: ['example:ember_0', 'example:ember_1'] },
  },
  {
    kind: atlasKind,
    name: 'blocks',
    id: 'example:blocks',
    data: {
      sources: [
        { type: 'minecraft:directory', source: 'block', prefix: 'block/' },
        { type: 'minecraft:single', resource: 'example:block/ruby_ore' },
      ],
    },
  },
  {
    kind: fontKind,
    name: 'icons',
    id: 'example:icons',
    data: {
      providers: [
        {
          type: 'bitmap',
          file: 'example:font/icons.png',
          ascent: 7,
          height: 8,
          chars: ['\uE000\uE001'],
        },
        { type: 'space', advances: { ' ': 4 } },
      ],
    },
  },
  {
    kind: postEffectKind,
    name: 'spider',
    id: 'minecraft:spider',
    data: {
      targets: { 'example:swap': { persistent: true, clear_color: [0, 0, 0, 1] } },
      passes: [
        {
          vertex_shader: 'example:post/tint',
          fragment_shader: 'example:post/tint',
          inputs: [
            { sampler_name: 'In', target: 'minecraft:main', bilinear: true },
            { sampler_name: 'Depth', target: 'minecraft:main', use_depth_buffer: true },
          ],
          output: 'example:swap',
          uniforms: { TintConfig: [{ type: 'vec4', value: [1, 0.5, 0.5, 1] }] },
        },
        {
          vertex_shader: 'example:post/tint',
          fragment_shader: 'example:post/copy',
          inputs: [{ sampler_name: 'In', target: 'example:swap' }],
          output: 'minecraft:main',
        },
      ],
    },
  },
  {
    kind: waypointStyleKind,
    name: 'ruby',
    id: 'example:ruby',
    data: {
      near_distance: 32,
      far_distance: 512,
      sprites: ['minecraft:default_0', 'minecraft:default_1', 'minecraft:default_2'],
    },
  },
  {
    kind: shaderKind,
    name: 'glow',
    id: 'example:program/glow',
    data: {
      vertex: 'example:program/glow',
      fragment: 'example:program/glow',
      samplers: [{ name: 'Sampler0' }, { name: 'Sampler1' }],
      uniforms: [{ name: 'GlowStrength', type: 'float', count: 1, values: [0.5] }],
      defines: { values: { STEPS: '4' }, flags: ['SOFT'] },
    },
  },
];

const fixturesRoot = new URL('./fixtures/', import.meta.url);

const fixtureUrl = (targetId: string, sample: Sample): URL =>
  new URL(
    `${targetId}/expected/${sample.kind.id.replace(/^minecraft:/, '')}/${sample.name}.json`,
    fixturesRoot,
  );

const element = (sample: Sample): Element => ({
  formatVersion: 1,
  id: sample.id,
  kind: sample.kind.id,
  data: sample.data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'golden lowering for %s',
  (targetId, bundle) => {
    it.each(SAMPLES.map((sample) => [`${sample.kind.id} ${sample.name}`, sample] as const))(
      '%s',
      async (_label, sample) => {
        const files = await lowerOn(
          bundle.target,
          sample.kind.lower(element(sample), bundle.target),
        );
        // `pack.mcmeta` lowers to one file per pack; every other kind to one resource file.
        const layers =
          sample.kind.id === packMcmetaKind.id ? ['resourcepack', 'datapack'] : ['resourcepack'];
        expect(files.map((file) => file.layer)).toEqual(layers);

        const indexes = await indexesFor(bundle);
        for (const file of files) {
          expect(file.schema).toBe(sample.kind.schema);
          expect(schemaErrors(indexes, file.schema ?? '', file.contents as Json)).toEqual([]);
        }

        const recorded = files.map((file) => ({
          contents: file.contents,
          layer: file.layer,
          path: file.path,
          schema: file.schema,
        }));
        // Single-file kinds keep the Phase 1 golden shape (one object, not an array).
        const actual = sortedJson(recorded.length === 1 ? recorded[0] : recorded);
        const url = fixtureUrl(targetId, sample);
        if (UPDATE) {
          await mkdir(dirname(fileURLToPath(url)), { recursive: true });
          await writeFile(url, actual);
        }
        expect(actual).toBe(await readFile(url, 'utf8'));
      },
    );
  },
);
