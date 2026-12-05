/**
 * Tests for the block recipes drawn in B492 (ADR 0092 D7, D8, D13 (b)): every block row is
 * drawn, each B492 recipe follows the pixel rules over the property test's colours, seeds,
 * finishes and details, the tiling ones tile, the see-through ones use only their alpha levels,
 * and each equals its golden PNG in `fixtures/art/blocks/` (`UPDATE_GOLDENS=1`). Every picture
 * here is MSM's own, made in code; no Minecraft texture is read or stored.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ART_RECIPE_INFO,
  type ArtLook,
  type ArtRecipeId,
  artLookPng,
  artPixels,
  artPng,
  artRecipeInfo,
  DEFAULT_COLOUR,
  PATTERN_RECIPES,
  PLACEHOLDER_PATTERNS,
  placeholderPng,
  setBlockPictureStyle,
} from '../src/index';

// These tests (and their goldens and the contact sheet) are of MSM's own recipes: the Classic
// block style (ADR 0135 D7). Blockloom's block pictures are tested in `art-blockloom.test.ts`.
setBlockPictureStyle('classic');

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'blocks');
const update = process.env.UPDATE_GOLDENS === '1';
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const SEEDS = [0, 1, 2, 3] as const;

/** The block recipes B492 draws, and the finish it adds to the storage block. */
const B492: readonly ArtRecipeId[] = [
  'plain',
  'stone',
  'cobblestone',
  'polished_stone',
  'bricks',
  'pillar_side',
  'pillar_top',
  'block_front',
  'stripped_log',
  'stripped_log_top',
  'door_top',
  'door_bottom',
  'trapdoor',
  'sapling',
  'crop_stage0',
  'crop_stage1',
  'crop_stage2',
  'crop_stage3',
  'portal',
  'portal_frame',
  'dirt',
  'grass_top',
  'grass_side',
  'sand',
  'gravel',
];

const blocks = ART_RECIPE_INFO.filter((info) => info.kind === 'block');
const owned = [...B492.map((id) => artRecipeInfo(id)), artRecipeInfo('block')];

describe('every block recipe is drawn (B492)', () => {
  it('has no block row left as a stub', () => {
    expect(blocks.filter((info) => !info.drawn).map((info) => info.id)).toEqual([]);
    // 37 block faces, and the lucky block of the game flows (B557).
    expect(blocks).toHaveLength(38);
  });

  it('leaves no block pattern on the placeholder fallback', () => {
    const blockPatterns = PLACEHOLDER_PATTERNS.filter(
      (pattern) => artRecipeInfo(PATTERN_RECIPES[pattern]).kind === 'block',
    );
    expect(blockPatterns.length).toBeGreaterThan(20);
    for (const pattern of blockPatterns) {
      expect(sha256(artPng(pattern)), pattern).not.toBe(sha256(placeholderPng(pattern)));
    }
  });

  it('gives the storage block a rough finish, unlike the gem and metal ones', () => {
    expect(artRecipeInfo('block').finishes).toEqual(['gem', 'metal', 'rough']);
    const look = { recipe: 'block' as const, colour: DEFAULT_COLOUR, seed: 1 };
    const rough = sha256(artLookPng({ ...look, finish: 'rough' }));
    expect(rough).not.toBe(sha256(artLookPng({ ...look, finish: 'gem' })));
    expect(rough).not.toBe(sha256(artLookPng({ ...look, finish: 'metal' })));
  });
});

describe.each(owned)('the block recipe $id (ADR 0092 D8)', (info) => {
  // The pixel rules and the seeds of every look are checked for every drawn recipe in
  // `art.test.ts` (B756: no second loop here).

  const finishes =
    info.id === 'block' ? ['rough'] : info.finishes.length > 0 ? info.finishes : [undefined];
  it.each(finishes)('equals its golden PNG (finish %s)', (finish) => {
    const png = artLookPng({ recipe: info.id, colour: DEFAULT_COLOUR, finish, seed: 0 });
    const file = join(goldens, `${info.id}${finish === undefined ? '' : `-${finish}`}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});

/** The alpha values a look uses. */
const alphas = (look: ArtLook): Set<number> => {
  const { data } = artPixels(look);
  const out = new Set<number>();
  for (let i = 3; i < data.length; i += 4) out.add(data[i] ?? 0);
  return out;
};

describe('shapes and see-through faces', () => {
  it('fills the solid faces edge to edge', () => {
    const solid = owned.filter(
      (info) =>
        !['sapling', 'trapdoor', 'portal'].includes(info.id) && !info.id.startsWith('crop_'),
    );
    for (const info of solid) {
      for (const seed of SEEDS) {
        expect([...alphas({ recipe: info.id, colour: DEFAULT_COLOUR, seed })], info.id).toEqual([
          255,
        ]);
      }
    }
  });

  it('draws the portal surface see-through at fixed levels only, the same for every colour', () => {
    for (const seed of SEEDS) {
      const used = alphas({ recipe: 'portal', colour: DEFAULT_COLOUR, seed });
      expect([...used].every((alpha) => [85, 170, 255].includes(alpha))).toBe(true);
      expect(used.has(85) && used.has(170)).toBe(true);
    }
  });

  it('cuts four holes in the trapdoor and leaves plants transparent around them', () => {
    const holes = (id: ArtRecipeId, seed: number): number => {
      const { data } = artPixels({ recipe: id, colour: DEFAULT_COLOUR, seed });
      let clear = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] === 0) clear += 1;
      return clear;
    };
    for (const seed of SEEDS) {
      expect(holes('trapdoor', seed)).toBe(16);
      expect(holes('sapling', seed)).toBeGreaterThan(128);
      for (const stage of [0, 1, 2, 3]) {
        expect(holes(`crop_stage${stage}` as ArtRecipeId, seed)).toBeGreaterThan(100);
      }
    }
  });

  it('grows the crop stalks taller each stage and draws the ripe produce in the second colour', () => {
    const tallest = (stage: number): number => {
      const { data } = artPixels({
        recipe: `crop_stage${stage}` as ArtRecipeId,
        colour: DEFAULT_COLOUR,
        seed: 0,
      });
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) if ((data[(y * 16 + x) * 4 + 3] ?? 0) > 0) return 16 - y;
      }
      return 0;
    };
    const heights = [0, 1, 2, 3].map(tallest);
    expect(heights[0]).toBeGreaterThanOrEqual(3);
    expect(heights[0]).toBeLessThanOrEqual(5);
    expect(heights[3]).toBeGreaterThanOrEqual(13);
    for (let s = 1; s < 4; s += 1) expect(heights[s] ?? 0).toBeGreaterThan(heights[s - 1] ?? 0);
    const look = { recipe: 'crop_stage3' as const, colour: DEFAULT_COLOUR, seed: 0 };
    expect(sha256(artLookPng({ ...look, accent: [40, 60, 200] }))).not.toBe(
      sha256(artLookPng(look)),
    );
  });
});
