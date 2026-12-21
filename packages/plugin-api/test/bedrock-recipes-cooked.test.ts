import { describe, expect, expectTypeOf, it } from 'vitest';
import { API_VERSION, type BedrockRecipeFacts } from '../src/index';

/** Plugin API 1.58.0: what Minecraft's own Bedrock furnace recipes cook (ADR 0160 F22, FX15). */
describe('1.58.0 additions (ADR 0160 F22, FX15)', () => {
  it('is version 1.58.0 or a later minor of 1', () => {
    const [major, minor] = API_VERSION.split('.').map(Number);
    expect(major).toBe(1);
    expect(minor).toBeGreaterThanOrEqual(58);
  });

  it('types the stations as optional lists of item ids', () => {
    expectTypeOf<BedrockRecipeFacts['cookedByMinecraft']>().toEqualTypeOf<
      Readonly<Record<string, readonly string[]>> | undefined
    >();
    const facts: BedrockRecipeFacts = { types: {}, ingredientTags: [], unlockContexts: [] };
    expect(facts.cookedByMinecraft).toBeUndefined();
  });
});
