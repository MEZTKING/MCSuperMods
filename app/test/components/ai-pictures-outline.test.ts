/**
 * The outline check per slot (2026-11-22, after MSM's leggings drawing let a round blob pass;
 * since ADR 0141, 2026-12-06, against the slot's reference; since Blockloom core 1.17.0, B950,
 * that reference is Blockloom's drawing for every item here): for every armour piece, tool, bow,
 * gem and ingot a round blob and a plain oval in the reference's own box fail the shape check,
 * while the reference in another colour and place passes. Blockloom varies a gem's cut and a
 * sword's blade with the seed, so the reference is compared at its own seed (Make with AI sends
 * the drawing of the seed it checks against).
 */
import { describe, expect, it } from 'vitest';
import {
  boxOval,
  checkPicture,
  fittedMask,
  MIN_MARKS_KEPT,
  shapeMatch,
} from '../../src/renderer/src/components/ai-pictures/checks';
import { AI_SLOTS, type AiSlot } from '../../src/renderer/src/components/ai-pictures/prompt';
import { drawnReference } from '../../src/renderer/src/components/ai-pictures/reference';
import type { RgbaImage } from '../../src/renderer/src/components/texture-editor/pixels';

const GOLD = [230, 180, 40] as const;

function drawing(recipe: string, colour: readonly [number, number, number], seed = 0): RgbaImage {
  const drawn = drawnReference({ recipe } as AiSlot, colour, seed);
  if (drawn === null) throw new Error(`No reference for ${recipe}.`);
  return drawn.image;
}

/** A filled round blob of `colour`, 16 by 16, like the onion the user got. */
function blob(colour: readonly [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if ((x - 7.5) ** 2 + ((y - 8.5) * 1.3) ** 2 < 30)
        data.set([...colour, 255], (y * 16 + x) * 4);
    }
  }
  return { width: 16, height: 16, data };
}

/** A 16 by 16 picture of `mask` (a 16 by 16 grid) in `colour`. */
function ofMask(mask: readonly boolean[], colour: readonly [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  mask.forEach((on, at) => {
    if (on) data.set([...colour, 255], at * 4);
  });
  return { width: 16, height: 16, data };
}

/** `image` moved by (dx, dy) on a 32 by 32 canvas (the check crops and fits, so place is free). */
function moved(image: RgbaImage, dx: number, dy: number): RgbaImage {
  const data = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const from = (y * image.width + x) * 4;
      data.set(image.data.subarray(from, from + 4), ((y + dy) * 32 + x + dx) * 4);
    }
  }
  return { width: 32, height: 32, data };
}

/**
 * The slots whose reference a round blob fails (ADR 0141 D8, measured by B962 on 2026-12-06;
 * since B950 the ingot too: Blockloom's ingot has sharp corners, where the placeholder's rounded
 * bar let a blob pass).
 */
const SLOTS = [
  'helmet',
  'chestplate',
  'leggings',
  'boots',
  'sword',
  'pickaxe',
  'axe',
  'shovel',
  'hoe',
  'bow',
  'gem',
  'ingot',
] as const;

describe('the outline check per slot', () => {
  it('covers the slots the brief names, each with its recipe', () => {
    for (const id of SLOTS) {
      expect(AI_SLOTS.find((slot) => slot.id === id)?.recipe, id).toBe(id);
    }
  });

  it('every reference is Blockloom’s drawing (core 1.17.0, B950)', () => {
    for (const id of SLOTS) {
      expect(drawnReference({ recipe: id } as AiSlot, GOLD)?.by, id).toBe('blockloom');
    }
  });

  for (const id of SLOTS) {
    describe(id, () => {
      const reference = drawing(id, GOLD);

      it('a round blob fails', () => {
        const check = checkPicture(blob(GOLD), { reference, colour: GOLD });
        expect(check.ok).toBe(false);
        expect(check.failures).toEqual(['shape']);
      });

      it('a plain oval in the drawing’s own box fails', () => {
        const oval = ofMask(boxOval(fittedMask(reference)), GOLD);
        const check = checkPicture(oval, { reference, colour: GOLD });
        expect(check.failures).toEqual(['shape']);
        expect(check.marks).toBeLessThan(MIN_MARKS_KEPT);
      });

      it('the reference passes, in another colour and moved', () => {
        const own = moved(drawing(id, [240, 196, 60]), 7, 3);
        const check = checkPicture(own, { reference, colour: GOLD });
        expect(check.ok).toBe(true);
        expect(check.overlap).toBeGreaterThan(0.95);
        expect(check.marks).toBeGreaterThan(0.95);
      });
    });
  }

  it('the round blob shares few of every slot’s marks', () => {
    for (const id of SLOTS) {
      const match = shapeMatch(blob(GOLD), drawing(id, GOLD));
      expect(match.marks, id).not.toBeNull();
      expect(match.marks ?? 1, id).toBeLessThan(MIN_MARKS_KEPT);
    }
  });

  it('the leggings drawing parts only at the feet, so a blob fails on its marks', () => {
    // Measured 2026-12-06 (B950): Blockloom's leggings are a solid block from the waist down
    // with the legs apart in the last row, too few clear pixels to count as gaps.
    const reference = drawing('leggings', GOLD);
    const match = shapeMatch(blob(GOLD), reference);
    expect(match.gaps).toBeNull();
    expect(match.marks ?? 1).toBeLessThan(MIN_MARKS_KEPT);
  });
});

/** `image` with every pixel of `part` (opaque there) painted `colour`. */
function repainted(
  image: RgbaImage,
  part: RgbaImage,
  colour: readonly [number, number, number],
): RgbaImage {
  const data = new Uint8ClampedArray(image.data);
  for (let at = 0; at < data.length; at += 4) {
    if ((part.data[at + 3] ?? 0) > 0) data.set([...colour, 255], at);
  }
  return { width: image.width, height: image.height, data };
}

describe("a tool's colour is its head's (B955)", () => {
  const TOOLS = ['sword', 'pickaxe', 'axe', 'shovel', 'hoe'] as const;
  const BLUE = [40, 80, 220] as const;

  for (const id of TOOLS) {
    it(`${id}: the head is found, and only its hue is held to the asked colour`, () => {
      const drawn = drawnReference({ recipe: id } as AiSlot, GOLD);
      const head = drawn?.head;
      if (drawn === undefined || drawn === null || head === undefined) {
        throw new Error(`No head for ${id}.`);
      }
      // The head is part of the drawing, not all of it: the handle stays out.
      const opaque = (image: RgbaImage) =>
        image.data.filter((value, at) => at % 4 === 3 && value > 0).length;
      expect(opaque(head)).toBeGreaterThan(0);
      expect(opaque(head)).toBeLessThan(opaque(drawn.image));
      const target = {
        reference: drawn.image,
        colour: GOLD,
        head: { of: drawn.image, part: head },
      };
      // The drawing itself, brown handle and all, is in the asked colour.
      expect(checkPicture(drawn.image, target).failures).toEqual([]);
      // The same outline with a blue head is not, even moved.
      const blueHead = moved(repainted(drawn.image, head, BLUE), 5, 9);
      expect(checkPicture(blueHead, target).failures).toEqual(['colour']);
      // A gold head on a blue handle still is.
      const rest = drawn.image.data.map((value, at) =>
        at % 4 === 3 && (head.data[at] ?? 0) > 0 ? 0 : value,
      );
      const blueHandle = repainted(drawn.image, { ...drawn.image, data: rest }, BLUE);
      expect(checkPicture(blueHandle, target).failures).toEqual([]);
    });
  }
});
