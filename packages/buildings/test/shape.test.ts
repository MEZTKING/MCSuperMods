import type { CopiedBlocks as FormatsCopiedBlocks } from '@msm/plugin-structures/formats';
import { describe, expectTypeOf, it } from 'vitest';
import type { CopiedBlocks } from '../src';

describe('the one shape', () => {
  it('is the shape `@msm/plugin-structures/formats` declares, both ways', () => {
    expectTypeOf<CopiedBlocks>().toEqualTypeOf<FormatsCopiedBlocks>();
    expectTypeOf<FormatsCopiedBlocks>().toEqualTypeOf<CopiedBlocks>();
  });
});
