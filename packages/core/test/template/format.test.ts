import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  elementCounts,
  holdsScripts,
  readTemplateManifest,
  TEMPLATE_MANIFEST_KEYS,
  TemplateFormatError,
  templateManifestText,
} from '../../src/template/index';
import { manifestFor, manifestJson, rubyBundle } from './helpers';

const valid = (): Record<string, Json> => manifestJson(rubyBundle());

function refusal(change: (json: Record<string, Json>) => void): TemplateFormatError {
  const json = valid();
  change(json);
  try {
    readTemplateManifest(json);
  } catch (error) {
    if (error instanceof TemplateFormatError) return error;
    throw error;
  }
  throw new Error('the manifest was read');
}

describe('template.json, format 1 (ADR 0161 D3)', () => {
  it('reads a valid manifest', () => {
    expect(readTemplateManifest(valid())).toEqual(manifestFor(rubyBundle()));
  });

  it('knows exactly the fields of D3 with formatVersion', () => {
    expect([...TEMPLATE_MANIFEST_KEYS]).toEqual([
      'author',
      'category',
      'description',
      'editions',
      'elements',
      'formatVersion',
      'hasScripts',
      'id',
      'licence',
      'madeWith',
      'plugins',
      'targets',
      'title',
      'version',
    ]);
  });

  it('writes sorted keys, two spaces and a final newline', () => {
    const text = templateManifestText(manifestFor(rubyBundle()));
    const keys = Object.keys(JSON.parse(text) as object);
    expect(keys).toEqual([...keys].sort());
    expect(text).toContain('\n  "formatVersion": 1,\n');
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('refuses an unknown field, naming it', () => {
    const error = refusal((json) => {
      json.run = 'node evil.js';
    });
    expect(error.field).toBe('run');
    expect(error.reason).toBe('is not a field this format knows');
    expect(error.message).toBe('template.json: "run" is not a field this format knows.');
  });

  it('refuses a missing or wrong formatVersion', () => {
    expect(refusal((json) => delete json.formatVersion).field).toBe('formatVersion');
    expect(refusal((json) => (json.formatVersion = 2)).field).toBe('formatVersion');
  });

  it('refuses an id that is not <author>.<name> in lower case', () => {
    for (const id of ['ruby', 'Someone.ruby', 'someone.ruby.ore', 'some one.ruby', '.ruby', 7]) {
      expect(refusal((json) => (json.id = id)).field, String(id)).toBe('id');
    }
  });

  it('refuses a title, description, category or author that is empty, padded, too long or not one line', () => {
    const limits: Record<string, number> = {
      title: 80,
      description: 200,
      category: 80,
      author: 200,
    };
    for (const [field, max] of Object.entries(limits)) {
      expect(refusal((json) => (json[field] = '')).reason).toBe('must not be empty');
      expect(refusal((json) => (json[field] = ' x')).reason).toBe(
        'must not start or end with spaces',
      );
      expect(refusal((json) => (json[field] = 'x'.repeat(max + 1))).reason).toBe(
        `must be at most ${max} characters`,
      );
      expect(refusal((json) => (json[field] = 'a\nb')).reason).toBe(
        'must be one line without control characters',
      );
      expect(refusal((json) => (json[field] = 3)).field).toBe(field);
    }
  });

  it('refuses a version or madeWith that is not semver', () => {
    for (const version of ['1', '1.0', 'v1.0.0', '01.0.0', '1.0.0+build']) {
      expect(refusal((json) => (json.version = version)).field, version).toBe('version');
    }
    expect(refusal((json) => (json.madeWith = 'latest')).field).toBe('madeWith');
    expect(readTemplateManifest({ ...valid(), madeWith: '1.5.41+abc' }).madeWith).toBe(
      '1.5.41+abc',
    );
  });

  it('takes only the three licences', () => {
    for (const licence of ['CC-BY-4.0', 'CC0-1.0', 'MIT']) {
      expect(readTemplateManifest({ ...valid(), licence }).licence).toBe(licence);
    }
    for (const licence of ['GPL-3.0-only', 'cc-by-4.0', 'All rights reserved']) {
      expect(refusal((json) => (json.licence = licence)).field, licence).toBe('licence');
    }
  });

  it('reads the targets sorted and refuses none, bad ids or repeats', () => {
    expect(readTemplateManifest({ ...valid(), targets: ['mc-99.1', 'mc-99.0'] }).targets).toEqual([
      'mc-99.0',
      'mc-99.1',
    ]);
    expect(refusal((json) => (json.targets = [])).field).toBe('targets');
    expect(refusal((json) => (json.targets = ['MC 99'])).field).toBe('targets');
    expect(refusal((json) => (json.targets = ['mc-99.0', 'mc-99.0'])).field).toBe('targets');
    expect(refusal((json) => (json.targets = 'mc-99.0')).field).toBe('targets');
  });

  it('reads the editions in one order and refuses none or an unknown one', () => {
    expect(readTemplateManifest({ ...valid(), editions: ['bedrock', 'java'] }).editions).toEqual([
      'java',
      'bedrock',
    ]);
    expect(readTemplateManifest({ ...valid(), editions: ['bedrock'] }).editions).toEqual([
      'bedrock',
    ]);
    expect(refusal((json) => (json.editions = [])).field).toBe('editions');
    expect(refusal((json) => (json.editions = ['pocket'])).field).toBe('editions');
  });

  it('reads plugins as id to range and refuses a bad id or range', () => {
    expect(
      readTemplateManifest({ ...valid(), plugins: { 'msm.extra-things': '^1.2.0' } }).plugins,
    ).toEqual({ 'msm.extra-things': '^1.2.0' });
    expect(refusal((json) => (json.plugins = { 'Bad Id': '^1.0.0' })).field).toBe('plugins.Bad Id');
    expect(refusal((json) => (json.plugins = { 'msm.x': '' })).field).toBe('plugins.msm.x');
    expect(refusal((json) => (json.plugins = { 'msm.x': 1 })).field).toBe('plugins.msm.x');
    expect(refusal((json) => (json.plugins = ['msm.x'])).field).toBe('plugins');
  });

  it('reads elements as kind to count and refuses none, a zero count or a bad kind', () => {
    expect(refusal((json) => (json.elements = {})).field).toBe('elements');
    expect(refusal((json) => (json.elements = { 'msm:block': 0 })).field).toBe(
      'elements.msm:block',
    );
    expect(refusal((json) => (json.elements = { 'msm:block': 1.5 })).field).toBe(
      'elements.msm:block',
    );
    expect(refusal((json) => (json.elements = { block: 1 })).field).toBe('elements.block');
  });

  it('refuses a pack metadata kind among the elements', () => {
    for (const kind of ['msm:mod', 'minecraft:pack_mcmeta']) {
      expect(refusal((json) => (json.elements = { [kind]: 1 })).reason).toMatch(
        /mod's own settings/,
      );
    }
  });

  it('refuses hasScripts that is not true or false', () => {
    expect(refusal((json) => (json.hasScripts = 'yes')).field).toBe('hasScripts');
  });

  it('counts kinds and says when a script, function or rule is there', () => {
    expect(
      elementCounts([{ kind: 'msm:item' }, { kind: 'msm:block' }, { kind: 'msm:item' }]),
    ).toEqual({ 'msm:block': 1, 'msm:item': 2 });
    expect(holdsScripts([{ kind: 'msm:block' }])).toBe(false);
    for (const kind of ['minecraft:function', 'msm:script', 'msm:rules']) {
      expect(holdsScripts([{ kind: 'msm:block' }, { kind }])).toBe(true);
    }
  });
});
