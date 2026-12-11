/**
 * The AI question before a publish and the `msm-ai` note (ADR 0152 D12; B1267): the note
 * written and read, a noted picture refused for the icon and the gallery, the hints from a
 * made-up history and the mod's pictures, and a Blockloom picture not flagged.
 */

import { readFileSync } from 'node:fs';
import { artLookPng, encodePng, pngTextEntries } from '@msm/plugin-library';
import { describe, expect, it } from 'vitest';
import {
  AI_NOTE_KEYWORD,
  readAiNote,
  withAiNote,
} from '../../src/renderer/src/components/ai-pictures/ai-note';
import { publishBlocked } from '../../src/renderer/src/publish/checks';
import {
  AI_HELPER_POINT_LABEL,
  AI_QUESTION_ID,
  aiHintLines,
  aiPictureCheck,
  aiQuestionCheck,
  helperChangesIn,
  historyPoints,
  MODRINTH_AI_PICTURE_RULE,
  notedPictures,
} from '../../src/renderer/src/publish/checks-ai';
import type { HistoryPointView } from '../../src/shared/history';

const plain = (): Uint8Array => encodePng(new Uint8Array(2 * 2 * 4).fill(200), 2, 2);
const NOTE = { service: 'Made-up Images', date: '2026-12-11' };

function point(kind: HistoryPointView['kind'], label: string): HistoryPointView {
  return {
    id: `${kind}-${label}`,
    sequence: 1,
    createdAt: '2026-12-11T12:00:00.000Z',
    kind,
    label,
    project: { name: 'Ruby', targets: ['mc-26.4'], namespaces: ['ruby'] },
    counts: { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
    files: 0,
    bytes: 0,
  };
}

describe('the msm-ai note', () => {
  it('is written after IHDR as a tEXt entry with the service and the date, and read back', () => {
    const noted = withAiNote(plain(), NOTE);
    expect(JSON.parse(pngTextEntries(noted)[AI_NOTE_KEYWORD] ?? '')).toEqual(NOTE);
    expect(readAiNote(noted)).toEqual(NOTE);
    // IHDR first, then the note.
    expect(String.fromCharCode(...noted.subarray(12, 16))).toBe('IHDR');
    expect(String.fromCharCode(...noted.subarray(37, 41))).toBe('tEXt');
    // Writing it again replaces the note rather than adding a second.
    const again = withAiNote(noted, { service: 'Made-up Photos', date: '2026-12-12' });
    expect(again.length).toBe(noted.length);
    expect(readAiNote(again)?.service).toBe('Made-up Photos');
  });

  it('leaves what is not a PNG alone, and finds no note on a plain picture', () => {
    const notPng = new Uint8Array([1, 2, 3]);
    expect(withAiNote(notPng, NOTE)).toBe(notPng);
    expect(readAiNote(plain())).toBeNull();
    expect(readAiNote(notPng)).toBeNull();
  });

  it('does not flag a Blockloom picture: its own note is not an AI note', () => {
    const drawn = artLookPng({ recipe: 'stone', colour: [128, 128, 128], seed: 1 });
    expect(Object.keys(pngTextEntries(drawn)).length).toBeGreaterThan(0);
    expect(readAiNote(drawn)).toBeNull();
    expect(aiPictureCheck('tryit:a.png', 'Stone', drawn, false)).toBeNull();
  });
});

describe('the AI question', () => {
  it('blocks Publish until it is answered', () => {
    const check = aiQuestionCheck();
    expect(check.sentence).toBe(
      'Did AI make a large part of this mod? Modrinth asks every project to say so.',
    );
    expect(publishBlocked([check])).toBe(true);
    expect(publishBlocked([check], new Set([AI_QUESTION_ID]))).toBe(false);
  });

  it('counts the AI helper’s applied changes from a made-up history', async () => {
    // The same words as the AI helper's `AI_BEFORE_LABEL` (read from its source, so this test
    // does not load the helper).
    const controller = readFileSync(
      new URL('../../src/renderer/src/components/ai/ai-controller.ts', import.meta.url),
      'utf8',
    );
    expect(controller).toContain(
      `export const AI_BEFORE_LABEL = ${JSON.stringify(AI_HELPER_POINT_LABEL)};`,
    );
    const AI_BEFORE_LABEL = AI_HELPER_POINT_LABEL;
    const points = [
      point('before', AI_BEFORE_LABEL),
      point('save', 'Changed Ruby block'),
      point('before', AI_BEFORE_LABEL),
      point('before', 'Before the Creator’s update'),
      point('published', 'Published 1.0.0'),
    ];
    expect(helperChangesIn(points)).toBe(2);
    expect(await historyPoints({ list: async () => ({ ok: true, points }) })).toHaveLength(5);
    expect(await historyPoints({ list: async () => ({ ok: false }) })).toEqual([]);
    expect(await historyPoints(undefined)).toEqual([]);
    expect(aiHintLines({ helperChanges: 2, pictures: [] })).toEqual([
      'The AI helper changed this mod 2 times (from its history).',
    ]);
    expect(aiHintLines({ helperChanges: 0, pictures: [] })).toEqual([
      'MCSuperMods knows of no AI-made changes or pictures in this mod.',
    ]);
  });

  it('finds the mod’s noted pictures', async () => {
    const project = {
      namespaces: [
        {
          name: 'ruby',
          elements: [],
          assets: [
            { path: 'textures/block/ruby.png', mediaType: 'image/png' },
            { path: 'textures/block/stone.png', mediaType: 'image/png' },
            { path: 'sounds/ruby.ogg', mediaType: 'audio/ogg' },
          ],
        },
      ],
    };
    const bytes: Record<string, Uint8Array> = {
      'textures/block/ruby.png': withAiNote(plain(), NOTE),
      'textures/block/stone.png': plain(),
    };
    const found = await notedPictures(project, async (_namespace, path) => {
      const read = bytes[path];
      if (read === undefined) throw new Error('not a picture');
      return read;
    });
    expect(found).toEqual(['ruby:textures/block/ruby.png']);
    expect(aiHintLines({ helperChanges: 1, pictures: found })).toEqual([
      'The AI helper changed this mod once (from its history).',
      '1 picture in this mod was made with Make with AI.',
    ]);
  });

  it('refuses a noted picture for the icon and the gallery, quoting Modrinth’s rule', () => {
    const noted = withAiNote(plain(), NOTE);
    const gallery = aiPictureCheck(
      'tryit:2026-12-11-1.png',
      'Try it, 11 December 2026 (1)',
      noted,
      false,
    );
    expect(gallery?.level).toBe('blocks');
    expect(gallery?.sentence).toBe(
      `Try it, 11 December 2026 (1) was made with Make with AI, so it cannot go in the gallery. Modrinth’s rules say: “${MODRINTH_AI_PICTURE_RULE}”`,
    );
    expect(aiPictureCheck('pack:pack.png', 'Pack picture', noted, true)?.sentence).toContain(
      'so it cannot be the icon.',
    );
    expect(aiPictureCheck('pack:pack.png', 'Pack picture', plain(), true)).toBeNull();
  });
});
