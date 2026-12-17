/**
 * Models and animations on Bedrock (ADR 0155 D6, A2; B1308): the stored documents go as they are,
 * with names unique in the add-on that a mob's client entity names, on MSM's own made-up models
 * and on every model and animation set of the library's examples.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BedrockAddonFacts,
  BedrockLowerContext,
  BedrockLowering,
  Element,
  JsonObject,
  TargetFacts,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerAnimation } from '../src/bedrock/animations';
import { lowerGeoModel } from '../src/bedrock/geometry';
import { animationName, geometryName } from '../src/bedrock/names';

let facts: BedrockAddonFacts;

beforeAll(async () => {
  const target = builtInTargets[0]?.target;
  const loaded = await target?.loadBedrockAddonFacts?.();
  if (loaded === undefined) throw new Error(`${target?.id} has no add-on facts`);
  facts = loaded;
});

function element(kind: string, id: string, data: JsonObject): Element {
  return {
    formatVersion: 1,
    id: id as `${string}:${string}`,
    kind,
    data,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** The host's identifier rule, for these tests: `/`, `-` and `.` become `_`. */
const bedrockIdOf = (id: string): string => id.replace(/[/.-]/g, '_');

function contextFor(one: Element): BedrockLowerContext {
  return {
    facts,
    target: {} as TargetFacts,
    bedrockId: bedrockIdOf(one.id),
    pictureOf: () => undefined,
    projectElement: () => undefined,
  };
}

const onlyJson = (lowering: BedrockLowering): { path: string; json: JsonObject } => {
  expect(lowering.files).toHaveLength(1);
  const [file] = lowering.files;
  if (file === undefined || !('json' in file.contents)) throw new Error('no JSON file');
  expect(file.pack).toBe('resources');
  return { path: file.path, json: file.contents.json as JsonObject };
};

const cube = { origin: [-4, 0, -4], size: [8, 8, 8], uv: [0, 0] };

describe('models and animations to Bedrock (ADR 0155 D6, A2, B1308)', () => {
  it('writes a model as stored, with a geometry name unique in the add-on', () => {
    const stored = {
      format_version: 1.12,
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.unknown', texture_width: 64, texture_height: 64 },
          bones: [{ name: 'body', pivot: [0, 0, 0], cubes: [cube] }],
        },
        {
          description: { identifier: 'geometry.unknown', texture_width: 16, texture_height: 16 },
          bones: [],
        },
      ],
    };
    const model = element('msm:geo_model', 'demo:entity/moth', stored);
    const { path, json } = onlyJson(lowerGeoModel(model, contextFor(model)));
    expect(path).toBe('models/entity/demo/entity_moth.geo.json');
    expect(json).toEqual({
      format_version: '1.12',
      'minecraft:geometry': [
        {
          description: {
            identifier: 'geometry.demo.entity_moth',
            texture_width: 64,
            texture_height: 64,
          },
          bones: [{ name: 'body', pivot: [0, 0, 0], cubes: [cube] }],
        },
        {
          description: {
            identifier: 'geometry.demo.entity_moth.1',
            texture_width: 16,
            texture_height: 16,
          },
          bones: [],
        },
      ],
    });
    expect((model.data as JsonObject)['minecraft:geometry']).toEqual(stored['minecraft:geometry']);
  });

  it('gives two models that share a stored name two names', () => {
    const data = {
      format_version: '1.12.0',
      'minecraft:geometry': [{ description: { identifier: 'geometry.unknown' }, bones: [] }],
    };
    const names = ['demo:entity/a', 'demo:entity/b'].map((id) => {
      const model = element('msm:geo_model', id, data);
      const geometry = onlyJson(lowerGeoModel(model, contextFor(model))).json[
        'minecraft:geometry'
      ] as JsonObject[];
      return (geometry[0]?.description as JsonObject | undefined)?.identifier;
    });
    expect(names).toEqual(['geometry.demo.entity_a', 'geometry.demo.entity_b']);
  });

  it('writes an animation set as stored, each animation under a name unique in the add-on', () => {
    const idle = {
      loop: true,
      animation_length: 2,
      bones: { body: { position: { '0.0': [0, 0, 0] } } },
    };
    const set = element('msm:animation', 'demo:entity/moth_animations', {
      format_version: '1.8.0',
      animations: { walk: { loop: true }, idle },
    });
    const { path, json } = onlyJson(lowerAnimation(set, contextFor(set)));
    expect(path).toBe('animations/demo/entity_moth_animations.animation.json');
    expect(json).toEqual({
      format_version: '1.8.0',
      animations: {
        'animation.demo.entity_moth_animations.idle': idle,
        'animation.demo.entity_moth_animations.walk': { loop: true },
      },
    });
  });

  it('gives the same names as the mobs plugin', () => {
    // Pinned the same in `@msm/plugin-entities`' `bedrock-mobs.test.ts`.
    expect(geometryName('demo:entity_moth')).toBe('geometry.demo.entity_moth');
    expect(geometryName('demo:entity_moth', 1)).toBe('geometry.demo.entity_moth.1');
    expect(animationName('demo:entity_moth_animations', 'walk')).toBe(
      'animation.demo.entity_moth_animations.walk',
    );
  });

  it('leaves out a model with no geometry and a set with no animation, by name', () => {
    const model = element('msm:geo_model', 'demo:entity/empty', { format_version: '1.12.0' });
    const set = element('msm:animation', 'demo:entity/empty', { animations: {} });
    for (const lowering of [
      lowerGeoModel(model, contextFor(model)),
      lowerAnimation(set, contextFor(set)),
    ]) {
      expect(lowering.files).toEqual([]);
      expect(lowering.leftOut).toHaveLength(1);
      expect(lowering.leftOut[0]?.reason).toBe('missing-name');
      expect(lowering.leftOut[0]?.part).toBeUndefined();
    }
  });
});

/** Every model and animation set of the library's examples. */
async function libraryElements(): Promise<Element[]> {
  const out: Element[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.name.endsWith('.json') && /[/\\](geo_model|animation)[/\\]/.test(path)) {
        const parsed = JSON.parse(await readFile(path, 'utf8')) as Element;
        if (parsed.kind === 'msm:geo_model' || parsed.kind === 'msm:animation') out.push(parsed);
      }
    }
  };
  await walk(fileURLToPath(new URL('../../../../examples', import.meta.url)));
  return out;
}

describe("the library's models and animations on Bedrock (B1308)", () => {
  it('writes every one, nothing left out', async () => {
    const elements = await libraryElements();
    const counts = { models: 0, animations: 0, leftOut: 0 };
    for (const one of elements) {
      const lowering =
        one.kind === 'msm:geo_model'
          ? lowerGeoModel(one, contextFor(one))
          : lowerAnimation(one, contextFor(one));
      counts.leftOut += lowering.leftOut.length;
      if (lowering.files.length === 1) {
        if (one.kind === 'msm:geo_model') counts.models += 1;
        else counts.animations += 1;
        const json = (lowering.files[0]?.contents as { json: JsonObject } | undefined)?.json ?? {};
        expect(json.format_version, one.id).toBe(one.kind === 'msm:geo_model' ? '1.12.0' : '1.8.0');
      }
    }
    // B1440's Bedrock creature adds one model and one animation.
    expect(counts).toEqual({ models: 50, animations: 40, leftOut: 0 });
  });
});
