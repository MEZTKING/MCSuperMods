import { describe, expect, it } from 'vitest';
import {
  bedrockManifestOf,
  bedrockPackRoles,
  bedrockVersionText,
  isMadeByMsm,
  readBedrockManifest,
} from '../../../src/index';
import { MADE_UP_UUIDS, madeUpBedrockManifest } from '../../helpers/made-up-packs';
import { addonFacts } from './facts';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('readBedrockManifest (ADR 0151 R4)', () => {
  it('reads a resource pack manifest written with a comment', async () => {
    const facts = await addonFacts();
    const read = readBedrockManifest(bytes(madeUpBedrockManifest(facts, 'resources')));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.manifest).toMatchObject({
      formatVersion: facts.manifest.formatVersion,
      name: 'MSM made-up looks',
      uuid: MADE_UP_UUIDS.resources,
      version: '1.2.3',
      minEngineVersion: facts.minEngineVersion.join('.'),
      lenient: true,
    });
    expect(read.manifest.modules).toEqual([
      {
        type: facts.manifest.modules.resources,
        uuid: MADE_UP_UUIDS.resourcesModule,
        version: '1.2.3',
      },
    ]);
    expect(bedrockPackRoles(read.manifest, facts)).toEqual({
      resources: true,
      behaviour: false,
      other: [],
    });
    expect(isMadeByMsm(read.manifest, facts)).toBe(false);
  });

  it('names a pack MSM exported, by the facts’ generated-with name', async () => {
    const facts = await addonFacts();
    const text = madeUpBedrockManifest(facts, 'behaviour', {
      generatedWith: facts.manifest.generatedWith,
    });
    const read = readBedrockManifest(bytes(text));
    expect(read.ok && isMadeByMsm(read.manifest, facts)).toBe(true);
    expect(read.ok && bedrockPackRoles(read.manifest, facts).behaviour).toBe(true);
  });

  it('counts a module type the facts do not list as another kind of pack', async () => {
    const facts = await addonFacts();
    const read = bedrockManifestOf({
      format_version: 2,
      header: { name: 'x', uuid: 'u', version: '2.0.0' },
      modules: [{ type: 'msm_made_up_type' }, { type: 3 }, 'not a module'],
      dependencies: [
        { uuid: 'd', version: [1, 0, 0] },
        { module_name: '@x/y', version: '1.0.0' },
        {},
      ],
      metadata: { authors: ['MSM', 4], generated_with: { b: [], a: [] } },
    });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.manifest.version).toBe('2.0.0');
    expect(read.manifest.dependencies).toEqual([
      { uuid: 'd', moduleName: null, version: '1.0.0' },
      { uuid: null, moduleName: '@x/y', version: '1.0.0' },
    ]);
    expect(read.manifest.authors).toEqual(['MSM']);
    expect(read.manifest.generatedWith).toEqual(['a', 'b']);
    expect(read.manifest.lenient).toBe(false);
    expect(bedrockPackRoles(read.manifest, facts)).toEqual({
      resources: false,
      behaviour: false,
      other: ['msm_made_up_type'],
    });
  });

  it.each([
    ['text that is not JSON', 'this is { not json', 'not JSON'],
    ['JSON without a header', '{"format_version": 2}', 'no header'],
    ['a header that is not an object', '{"header": "x"}', 'no header'],
    ['a list', '[1, 2]', 'no header'],
  ])('refuses %s in one sentence', (_name, text, words) => {
    const read = readBedrockManifest(bytes(text));
    expect(read.ok).toBe(false);
    if (!read.ok) expect(read.reason).toContain(words);
  });

  it('reads versions from lists and strings only', () => {
    expect(bedrockVersionText([1, 26, 60])).toBe('1.26.60');
    expect(bedrockVersionText('1.0.0')).toBe('1.0.0');
    expect(bedrockVersionText([1, -1, 0])).toBeNull();
    expect(bedrockVersionText([1.5])).toBeNull();
    expect(bedrockVersionText('one')).toBeNull();
    expect(bedrockVersionText([])).toBeNull();
    expect(bedrockVersionText(3)).toBeNull();
  });
});
