/**
 * The 26.3 eject draws a fluid's cauldron in the fluid's `tint` (ADR 0148 D6), as the runtime's
 * `MsmRuntimeClient` does: one `BlockColorRegistry` line a tinted cauldron in the client
 * entrypoint, with a constant source of full alpha; a fluid without a tint, or without a
 * cauldron, gets none.
 */
import type { DefinitionInput, JavaProjectInput, JsonObject } from '@msm/plugin-api';
import { generateJavaProject as generate } from '@msm/target-java-project/internals';
import { describe, expect, it } from 'vitest';
import { seams } from '../../src/java-project/seams';

/** The shared generator with 26.3's seams, as `loadJavaProject` makes it (ADR 0157 D1). */
const generateJavaProject = (input: JavaProjectInput) => generate(input, seams);

function fluid(path: string, definition: JsonObject): DefinitionInput {
  return { id: `msm_test:${path}`, path: `msm/msm_test/fluid/${path}.json`, definition };
}

function client(fluids: DefinitionInput[]): string {
  const input: JavaProjectInput = {
    modId: 'msm_test',
    javaPackage: 'msm_test',
    modClassName: 'MsmTestMod',
    blocks: [],
    items: [],
    entities: [],
    geckolib: false,
    fluids,
  };
  const file = generateJavaProject(input).files.find(
    (f) => f.path === 'src/main/java/msm_test/client/MsmTestModClient.java',
  );
  expect(file).toBeDefined();
  return typeof file?.contents === 'string' ? file.contents : '';
}

describe('cauldron tint in the 26.3 eject', () => {
  it('registers a tinted cauldron with its fluid colour at full alpha', () => {
    const source = client([
      fluid('tinted_pot', {
        format: 1,
        behaves_like: 'water',
        tint: 0xe0a020,
        cauldron: { levels: true },
      }),
    ]);
    expect(source).toContain(
      'BuiltInRegistries.BLOCK.getOptional(Identifier.fromNamespaceAndPath("msm_test", "tinted_pot_cauldron")).ifPresent(block -> BlockColorRegistry.register(List.of(BlockTintSources.constant(0xFFE0A020)), block));',
    );
    expect(source).toContain(
      'import net.fabricmc.fabric.api.client.rendering.v1.BlockColorRegistry;',
    );
    expect(source).toContain('import net.minecraft.client.color.block.BlockTintSources;');
  });

  it('leaves a cauldron without a tint and a tint without a cauldron alone', () => {
    const source = client([
      fluid('plain_pot', { format: 1, behaves_like: 'none', cauldron: {} }),
      fluid('green', { format: 1, behaves_like: 'water', tint: 0x22cc44 }),
    ]);
    expect(source).not.toContain('BlockColorRegistry');
    expect(source).toContain('FluidRenderers.init();');
  });
});
