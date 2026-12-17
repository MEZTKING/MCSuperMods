/**
 * The fixture templates of the tests (B1457), made from code with MCSuperMods' own stand-ins:
 * pictures drawn here as flat colours, no Minecraft file. `UPDATE_GOLDENS=1` packs them into
 * `fixtures/packages/` and writes the fixture catalogue in `fixtures/catalogue/`.
 *
 * @packageDocumentation
 */

import {
  elementCounts,
  holdsScripts,
  type TemplateManifest,
  templateEntries,
} from '@msm/core/template';
import { createZipBytes } from '@msm/exporters';
import type { ContentBundle, Json, ResourceLocation } from '@msm/plugin-api';
import { encodePng } from '@msm/plugin-library';

/** A template before it is packed. */
export interface FixtureTemplate {
  manifest: TemplateManifest;
  bundle: ContentBundle;
  picture: Uint8Array | null;
}

/** The invented MCSuperMods version the fixtures are made with. */
export const MADE_WITH = '9.9.0';

/** A flat picture of one colour, `size` pixels square. */
export function flatPicture(red: number, green: number, blue: number, size = 16): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = red;
    pixels[i + 1] = green;
    pixels[i + 2] = blue;
    pixels[i + 3] = 255;
  }
  return encodePng(pixels, size, size);
}

/**
 * A picture that does not compress (each pixel from a fixed sequence), about `bytes` long: a
 * package above 1 MB without being anything but a picture.
 */
export function noisyPicture(bytes: number): Uint8Array {
  const size = Math.ceil(Math.sqrt(bytes / 4));
  const pixels = new Uint8Array(size * size * 4);
  let state = 0x2545f491;
  for (let i = 0; i < pixels.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    pixels[i] = i % 4 === 3 ? 255 : state & 0xff;
  }
  return encodePng(pixels, size, size);
}

const id = (text: string): ResourceLocation => text as ResourceLocation;

function manifest(
  fields: Pick<
    TemplateManifest,
    'id' | 'title' | 'description' | 'category' | 'version' | 'author' | 'licence'
  >,
  bundle: ContentBundle,
): TemplateManifest {
  return {
    formatVersion: 1,
    ...fields,
    madeWith: MADE_WITH,
    targets: ['mc-26.3', 'mc-26.4'],
    editions: ['java'],
    plugins: {},
    elements: elementCounts(bundle.elements),
    hasScripts: holdsScripts(bundle.elements),
  };
}

/** A block that drops itself, drawn from one picture, with its model. */
function blockElements(name: string): ContentBundle['elements'] {
  return [
    {
      id: id(`{{namespace}}:${name}`),
      kind: 'msm:block',
      data: {
        components: {
          'msm:breakable': { hardness: 3, min_tier: 'stone', resistance: 3, tool: 'pickaxe' },
        },
        format: 1,
        item: { creative_tab: 'minecraft:building_blocks' },
        loot: 'self',
        model: `{{namespace}}:block/${name}`,
        sound_type: 'stone',
      } as Json,
    },
    {
      id: id(`{{namespace}}:block/${name}`),
      kind: 'minecraft:model',
      data: {
        parent: 'minecraft:block/cube_all',
        textures: { all: `{{namespace}}:block/${name}` },
      },
    },
  ];
}

/** Ann's block of ruby: 1.0.0 the block, 1.1.0 with a recipe. */
export function rubyBlock(version: '1.0.0' | '1.1.0'): FixtureTemplate {
  const elements = blockElements('{{name}}_block');
  if (version === '1.1.0') {
    elements.push({
      id: id('{{namespace}}:{{name}}_block'),
      kind: 'minecraft:recipe',
      data: {
        category: 'building',
        key: { X: 'minecraft:redstone' },
        pattern: ['XX', 'XX'],
        result: { count: 1, id: '{{namespace}}:{{name}}_block' },
        type: 'minecraft:crafting_shaped',
      },
    });
  }
  const bundle: ContentBundle = {
    elements,
    assets: [
      {
        namespace: '{{namespace}}',
        path: 'textures/block/{{name}}_block.png',
        bytes: flatPicture(170, 30, 40),
      },
    ],
  };
  return {
    manifest: manifest(
      {
        id: 'ann.ruby-block',
        title: 'Block of ruby',
        description: 'A red block that drops itself when mined with a pickaxe.',
        category: 'Blocks',
        version,
        author: 'Ann',
        licence: 'CC-BY-4.0',
      },
      bundle,
    ),
    bundle,
    picture: flatPicture(170, 30, 40, 32),
  };
}

/** Ann's second template: a lamp block. */
export function glowLamp(extra: Partial<FixtureTemplate> = {}): FixtureTemplate {
  const bundle: ContentBundle = {
    elements: blockElements('{{name}}_lamp'),
    assets: [
      {
        namespace: '{{namespace}}',
        path: 'textures/block/{{name}}_lamp.png',
        bytes: flatPicture(240, 220, 90),
      },
    ],
  };
  return {
    manifest: manifest(
      {
        id: 'ann.glow-lamp',
        title: 'Glow lamp',
        description: 'A warm yellow block for lighting a room.',
        category: 'Blocks',
        version: '1.0.0',
        author: 'Ann',
        licence: 'CC-BY-4.0',
      },
      bundle,
    ),
    bundle,
    picture: flatPicture(240, 220, 90, 32),
    ...extra,
  };
}

/** Bo's chime: a function, so it has scripts. */
export function chime(): FixtureTemplate {
  const bundle: ContentBundle = {
    elements: [
      {
        id: id('{{namespace}}:{{name}}'),
        kind: 'minecraft:function',
        data: { lines: ['# Says hello to everyone', 'say Hello from {{Name}}'] },
      },
    ],
    assets: [],
  };
  return {
    manifest: manifest(
      {
        id: 'bo.chime',
        title: 'Chime',
        description: 'A function that says hello to everyone.',
        category: 'Functions',
        version: '1.0.0',
        author: 'Bo',
        licence: 'CC0-1.0',
      },
      bundle,
    ),
    bundle,
    picture: flatPicture(60, 120, 200, 32),
  };
}

/** A template's package: its entries zipped as every MCSuperMods archive is (sorted, fixed times). */
export function packageOf(template: FixtureTemplate): Uint8Array {
  return createZipBytes(
    templateEntries(template.bundle, template.manifest, template.picture).map((entry) => ({
      path: entry.path,
      data: entry.bytes,
    })),
  );
}

/** A zip of any entries, for packages the format refuses. */
export function zipOf(entries: Record<string, Uint8Array | string>): Uint8Array {
  return createZipBytes(
    Object.entries(entries).map(([path, data]) => ({
      path,
      data: typeof data === 'string' ? new TextEncoder().encode(data) : data,
    })),
  );
}
