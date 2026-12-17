/** The review's words for a Bedrock pack (ADR 0151 R4): groups, reasons and the summary. */
import { describe, expect, it } from 'vitest';
import {
  madeUpBedrockBehaviourPack,
  madeUpBedrockResourcePack,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import { placeBedrockPacks } from '../../../src/renderer/src/bring-in/bedrock/places';
import {
  BEDROCK_BEHAVIOUR_WORDS,
  BEDROCK_LEFT_OUT_WORDS,
  BEDROCK_UNMATCHED_WORDS,
  bedrockReport,
  languageWords,
} from '../../../src/renderer/src/bring-in/bedrock/report';
import { addonFacts } from './facts';
import { openedBedrock } from './made-up';

describe('bedrockReport (ADR 0151 R4)', () => {
  it('groups an add-on in words, with no path or id in a line', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const opened = openedBedrock(
      {
        [`Looks${ending}/`]: madeUpBedrockResourcePack(facts),
        [`Rules${ending}/`]: madeUpBedrockBehaviourPack(facts),
      },
      facts,
    );
    const report = bedrockReport(
      placeBedrockPacks({ facts, ...opened, namespace: 'msm_brought_in', listing: null }),
    );
    expect(report.summary).toBe(
      '5 pictures, 1 sound and words in 2 languages come in; 3 things are left out.',
    );
    expect(report.groups.map((group) => group.id)).toEqual([
      'own-pictures',
      'sounds',
      'words',
      'left-out',
      'behaviour',
    ]);
    const pictures = report.groups[0];
    expect(pictures?.note).toBe(BEDROCK_UNMATCHED_WORDS);
    expect(pictures?.lines).toContainEqual({ name: 'soft stone', detail: 'Block picture' });
    expect(pictures?.lines).toContainEqual({
      name: 'glow stone msm',
      detail: 'Block picture that moves',
    });
    expect(report.groups[2]?.lines.map((line) => line.detail)).toEqual(['1 line', '1 line']);
    const leftOut = report.groups[3];
    expect(leftOut?.lines).toContainEqual({
      name: 'beep',
      detail: BEDROCK_LEFT_OUT_WORDS['sound-form'],
    });
    expect(leftOut?.note).toContain('blend frames');
    expect(report.groups[4]?.note).toBe(BEDROCK_BEHAVIOUR_WORDS);
    expect(report.groups[4]?.lines).toContainEqual({ name: 'Scripts', detail: '1 file' });
    for (const group of report.groups) {
      for (const line of group.lines) expect(line.name, group.id).not.toContain('/');
    }
  });

  it('says when nothing comes in, and one thing in the singular', () => {
    const empty = {
      pictures: [],
      animations: [],
      sounds: [],
      soundEvents: [],
      words: [],
      packName: null,
      packDescription: null,
      packPicture: null,
      packPictureConvert: false,
      leftOut: [],
      behaviour: [],
      unmatched: false,
      edition: 'java' as const,
      own: [],
      record: null,
    };
    expect(bedrockReport(empty)).toEqual({
      summary: 'Nothing of this pack comes into a Java mod.',
      groups: [],
    });
    // A Bedrock project (ADR 0160 D4) says it without Java.
    expect(bedrockReport({ ...empty, edition: 'bedrock' }).summary).toBe(
      'Nothing of this pack comes in.',
    );
    const one = bedrockReport({
      ...empty,
      pictures: [
        {
          from: 'a',
          namespace: 'minecraft',
          assetPath: 'x',
          minecraft: true,
          convert: false,
          group: 'items',
          bedrockName: 'textures/items/apple_msm',
          shortNames: [],
        },
      ],
    });
    expect(one.summary).toBe('1 picture comes in.');
    expect(one.groups[0]?.title).toBe('Pictures matched to Minecraft’s');
  });

  it('names a language left out by its name, with the count of its words', () => {
    const report = bedrockReport({
      pictures: [],
      animations: [],
      sounds: [],
      soundEvents: [],
      words: [],
      packName: null,
      packDescription: null,
      packPicture: null,
      packPictureConvert: false,
      leftOut: [
        { from: 'texts/fr_CA.lang', reason: 'own-name', detail: '3' },
        { from: 'texts/zz_QQ.lang', reason: 'no-locale', detail: 'zz_QQ' },
      ],
      behaviour: [],
      unmatched: false,
      edition: 'java' as const,
      own: [],
      record: null,
    });
    expect(report.groups[0]?.lines).toEqual([
      { name: 'Canadian French', detail: `3 lines: ${BEDROCK_LEFT_OUT_WORDS['own-name']}` },
      { name: 'zz_QQ', detail: BEDROCK_LEFT_OUT_WORDS['no-locale'] },
    ]);
  });

  it('names languages in English, and falls back to the locale', () => {
    expect(languageWords('en_gb')).toBe('British English');
    expect(languageWords('zz_qq')).toBe('zz_qq');
  });
});
