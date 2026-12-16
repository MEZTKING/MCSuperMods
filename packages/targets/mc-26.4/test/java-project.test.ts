/**
 * The 26.4 Java generator (ADR 0157, B1342): the shared generator with this target's seams. The
 * vanilla tables are tied to the facts and vendored data, the argument types to the facts, and the
 * seams the spike B1340 found (C01 to C20, C16b) are checked in what they generate. The six samples
 * are ejected, built and started on 26.4 by the exporters' golden tests and CI.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DefinitionInput, JavaProjectInput, JsonObject } from '@msm/plugin-api';
import { generateJavaProject as generate } from '@msm/target-java-project/internals';
import { describe, expect, it } from 'vitest';
import { target } from '../src/index';
import { javaProjectGenerator } from '../src/java-project/index';
import { RUNTIME_CLIENT_SEAMS } from '../src/java-project/runtime-client-seams.generated';
import {
  ARGUMENT_TYPES,
  PARTICLE_OPTIONS,
  SOUND_TYPES,
  seams,
  VANILLA_MOB_EFFECTS,
  VANILLA_PROJECTILE_ITEMS,
} from '../src/java-project/seams';

const here = dirname(fileURLToPath(import.meta.url));

/** The shared generator with 26.4's seams, as `loadJavaProject` makes it (ADR 0157 D1). */
const generateJavaProject = (input: JavaProjectInput) => generate(input, seams);

function input(parts: Partial<JavaProjectInput>): JavaProjectInput {
  return {
    modId: 'msm_test',
    javaPackage: 'msm_test',
    modClassName: 'MsmTestMod',
    blocks: [],
    items: [],
    entities: [],
    geckolib: false,
    ...parts,
  };
}

function definition(kind: string, path: string, json: JsonObject): DefinitionInput {
  return { id: `msm_test:${path}`, path: `msm/msm_test/${kind}/${path}.json`, definition: json };
}

function text(files: readonly { path: string; contents: string }[], suffix: string): string {
  const file = files.find((entry) => entry.path.endsWith(suffix));
  if (file === undefined) throw new Error(`${suffix} was not generated`);
  return file.contents;
}

const golem = (renderer?: string): JsonObject => ({
  format: 1,
  category: 'creature',
  size: { width: 1, height: 2 },
  components: {
    'msm:animated_model': {
      model: 'msm_test:entity/golem',
      texture: 'msm_test:entity/golem',
      animations: 'msm_test:entity/golem_animations',
      idle: 'idle',
      walk: 'walk',
      ...(renderer === undefined ? {} : { renderer }),
    },
    'msm:health': { max: 20 },
  },
});

describe('the 26.4 vanilla tables', () => {
  it('lists the target fact projectile items, the ice ball included', () => {
    expect(VANILLA_PROJECTILE_ITEMS).toEqual(target.entities?.projectileItems);
    expect(VANILLA_PROJECTILE_ITEMS).toContain('minecraft:ice_ball');
    expect(seams.vanilla.projectileItems).toBe(VANILLA_PROJECTILE_ITEMS);
  });

  it('knows the vendored mob_effect registry, freezing included', async () => {
    const registries = JSON.parse(
      await readFile(join(here, '..', 'vendor', 'mcmeta', 'registries.json'), 'utf8'),
    ) as Record<string, string[]>;
    expect([...VANILLA_MOB_EFFECTS]).toEqual(registries.mob_effect);
    expect(seams.vanilla.mobEffects).toBe(VANILLA_MOB_EFFECTS);
  });

  it('knows the options of every particle type that takes any, from the vendored registry and mcdoc', async () => {
    const registries = JSON.parse(
      await readFile(join(here, '..', 'vendor', 'mcmeta', 'registries.json'), 'utf8'),
    ) as Record<string, string[]>;
    const symbols = JSON.parse(
      await readFile(join(here, '..', 'vendor', 'vanilla-mcdoc', 'symbols.json'), 'utf8'),
    ) as {
      mcdoc: Record<string, McdocType>;
      'mcdoc/dispatcher': Record<string, Record<string, McdocType>>;
    };
    const dispatcher = symbols['mcdoc/dispatcher']['minecraft:particle'] ?? {};
    const withOptions: Record<string, [string, string][]> = {};
    for (const id of registries.particle_type ?? []) {
      const ref = dispatcher[id];
      if (ref === undefined) continue;
      const fields = currentFields(symbols.mcdoc, ref);
      if (fields.length > 0) withOptions[`minecraft:${id}`] = fields.sort();
    }
    expect(Object.keys(PARTICLE_OPTIONS).sort()).toEqual(Object.keys(withOptions).sort());
    for (const [id, fields] of Object.entries(PARTICLE_OPTIONS)) {
      expect(withOptions[id], id).toEqual(
        Object.entries(fields)
          .map(([key, field]) => [key, field.required ? 'required' : 'optional'])
          .sort(),
      );
    }
    expect(seams.vanilla.particleOptions).toBe(PARTICLE_OPTIONS);
  });

  it("gives the facts' 138 block sound sets and the format's amethyst (C01)", () => {
    expect(SOUND_TYPES).toEqual([...(target.blocks?.soundTypes ?? []), 'amethyst']);
    expect(SOUND_TYPES).toHaveLength(139);
    expect(seams.blocks.soundTypeConstant('AMETHYST')).toBe('AMETHYST_BLOCK');
    expect(seams.blocks.soundTypeConstant('WOOD')).toBe('WOOD');
  });

  it('writes the argument types as the facts list them (C16, C16b)', () => {
    const facts = target.commands?.argumentTypes ?? {};
    expect(Object.keys(ARGUMENT_TYPES)).toEqual(Object.keys(facts));
    for (const [name, kind] of Object.entries(ARGUMENT_TYPES)) {
      expect({ parser: kind.parser, properties: kind.properties }, name).toEqual({
        parser: facts[name]?.parser,
        properties: facts[name]?.properties,
      });
      // The command tree holds only the game's own argument classes (B1340: the server stops).
      expect(kind.java.startsWith('com.mojang.brigadier.'), name).toBe(false);
    }
  });

  it('copies exactly the runtime overlay seams of the client batch and the fluid Mixin (C18, C19)', () => {
    expect(Object.keys(RUNTIME_CLIENT_SEAMS).sort()).toEqual([
      'client/HudRegistration.java',
      'client/RenderCalls.java',
      'client/blockentity/BlockEntityRendererRegistration.java',
      'client/blockentity/VersionedBlockEntityRenderer.java',
      'client/fluid/FluidFog.java',
      'client/fog/FogRendererMixin.java',
      'client/screen/ScreenDraw.java',
      'client/screen/ScreenRegistration.java',
      'client/screen/VersionedContainerScreen.java',
      'client/vanilla/VersionedMobRenderer.java',
      'registry/container/SlotFactory.java',
      'registry/machine/Fuels.java',
      'registry/screen/ScreenMenus.java',
      'scripting/VersionedCalls.java',
    ]);
    expect(seams.clientSeams).toBe(RUNTIME_CLIENT_SEAMS);
    expect(Object.keys(seams.fluids.entityMixins)).toEqual(['mixin/EntityFluidMixin.java']);
    expect(seams.geckolibMobs.projects).toBe('with-a-geckolib-mob');
  });
});

describe('the 26.4 Java project', () => {
  it('is loaded on first use, from a chunk of its own', async () => {
    expect(target.javaProject).toBeUndefined();
    expect(await target.loadJavaProject?.()).toBe(javaProjectGenerator);
  });

  it("draws auto and vanilla mobs with the runtime's renderer, without GeckoLib (ADR 0157 D5)", () => {
    const { files } = generateJavaProject(
      input({
        entities: [
          definition('entity', 'golem', golem()),
          definition('entity', 'plain_golem', golem('vanilla')),
        ],
      }),
    );
    // GeckoLib's file paths and words remain in comments; no code names a GeckoLib class.
    expect(files.some((file) => file.contents.includes('com.geckolib'))).toBe(false);
    for (const copied of [
      'msm/client/vanilla/MsmVanillaRenderer.java',
      'msm/client/vanilla/MsmVanillaModel.java',
      'msm/client/vanilla/MsmVanillaRenderState.java',
      'msm/client/mob/HandChain.java',
      'msm/client/vanilla/MobLook.java',
      'msm/mob/DrawnMob.java',
    ]) {
      expect(files.map((file) => file.path)).toContain(`src/main/java/msm_test/${copied}`);
    }
    const renderer = text(files, '/msm/client/vanilla/MsmVanillaRenderer.java');
    expect(renderer).toContain('package msm_test.msm.client.vanilla;');
    expect(renderer).not.toContain('dev.mcsupermods');
    expect(renderer).not.toMatch(/\bEntityComponents\b|\bMsmMob\b|\bMobAnimations\b/);
    const entity = text(files, '/entity/GolemEntity.java');
    expect(entity).toContain('implements DrawnMob');
    expect(entity).toContain('DATA_ANIM');
    const client = text(files, '/client/MsmTestModClient.java');
    expect(client).toContain(
      'EntityRenderers.register(BuiltInClientRegistries.ENTITY_RENDERER, ModEntities.GOLEM, MsmVanillaRenderer.provider(',
    );
    expect(client).toContain('new MobLook(');
  });

  it('refuses a geckolib mob by name when it is given no GeckoLib', () => {
    expect(() =>
      generateJavaProject(input({ entities: [definition('entity', 'golem', golem('geckolib'))] })),
    ).toThrow(/renderer geckolib cannot be ejected for this Minecraft version/);
  });

  it("keeps the runtime's renderer with GeckoLib given, when no mob asks for GeckoLib (B1219)", () => {
    const entities = [
      definition('entity', 'golem', golem()),
      definition('entity', 'plain_golem', golem('vanilla')),
    ];
    const without = generateJavaProject(input({ entities })).files;
    const given = generateJavaProject(input({ entities, geckolib: true })).files;
    expect(given).toEqual(without);
  });

  it("draws every mob with GeckoLib and 26.3's notes in a project with a geckolib mob (B1219)", () => {
    const { files } = generateJavaProject(
      input({
        geckolib: true,
        entities: [
          definition('entity', 'golem', golem('geckolib')),
          definition('entity', 'plain_golem', golem('vanilla')),
          definition('entity', 'auto_golem', golem()),
        ],
      }),
    );
    const paths = files.map((file) => file.path);
    expect(paths.some((path) => path.includes('/msm/client/vanilla/'))).toBe(false);
    expect(paths).not.toContain('src/main/java/msm_test/msm/mob/DrawnMob.java');
    expect(paths).toContain('src/main/java/msm_test/client/entity/GeoModelBase.java');
    for (const name of ['Golem', 'PlainGolem', 'AutoGolem']) {
      const entity = text(files, `/entity/${name}Entity.java`);
      expect(entity, name).toContain('GeoEntity');
      expect(entity, name).not.toContain('DrawnMob');
      expect(paths, name).toContain(`src/main/java/msm_test/client/entity/${name}Model.java`);
    }
    expect(text(files, '/client/MsmTestModClient.java')).not.toContain('MsmVanillaRenderer');
  });

  it('gives a dispensable throwable its dispense_behavior component, and no other (C08, C20)', () => {
    const throwable = (dispensable: boolean): JsonObject => ({
      format: 1,
      components: { 'msm:throwable': { damage: 1, speed: 3, dispensable } },
    });
    const { files } = generateJavaProject(
      input({
        items: [
          definition('item', 'dart', throwable(true)),
          definition('item', 'boomerang', throwable(false)),
        ],
      }),
    );
    const items = text(files, '/ModItems.java');
    expect(items.match(/DataComponents\.DISPENSE_BEHAVIOR/g)).toHaveLength(1);
    expect(items).toContain(
      'ShootProjectileDispenseBehavior.builder().power(1.1f * 3.0f / 1.5f).build()))))); // dispensable',
    );
    expect(items).not.toContain('registerProjectileBehavior');
    expect(text(files, '/item/ThrowableItem.java')).not.toContain('createDispenseConfig');
  });

  it('names block sound sets, the own set by the block id, and DEFAULT_WOOD (C01 to C05)', () => {
    const { files } = generateJavaProject(
      input({
        blocks: [
          definition('block', 'crystal', { format: 1, sound_type: 'amethyst' }),
          definition('block', 'chime', {
            format: 1,
            sound_type: 'stone',
            block_sounds: { break: 'minecraft:block.amethyst_block.break', volume: 0.8 },
          }),
          definition('block', 'gate', {
            format: 1,
            type: 'door',
            set_type: 'wood',
            block_sounds: { place: 'minecraft:block.wood.place' },
          }),
        ],
      }),
    );
    const blocks = text(files, '/ModBlocks.java');
    expect(blocks).toContain('.sound(BlockSoundSets.AMETHYST_BLOCK)');
    expect(blocks).toContain(
      '.sound(ModBlocks.ownSounds(Identifier.fromNamespaceAndPath("msm_test", "chime")))',
    );
    expect(blocks).toContain(
      'public static ResourceKey<BlockSoundSet> ownSounds(Identifier block) {',
    );
    expect(text(files, '/block/GateBlock.java')).toContain(
      'ModBlocks.ownSetType(Identifier.fromNamespaceAndPath("msm_test", "gate"), BlockSetType.DEFAULT_WOOD, ModBlocks.ownSounds(',
    );
    expect(blocks).toContain('sounds != null ? sounds : base.blockSoundSet()');
    expect(blocks).not.toMatch(/\bSoundType\b/);
  });

  it("builds commands from the game's own argument classes, with 26.4's permission check (C15, C16b)", () => {
    const { files } = generateJavaProject(
      input({
        commands: [
          definition('command', 'kit', {
            format: 1,
            name: 'kit',
            permission: 2,
            function: 'msm_test:give_kit',
            arguments: [
              { name: 'who', type: 'player' },
              { name: 'count', type: 'integer', min: 1, max: 16 },
              { name: 'when', type: 'time' },
              { name: 'where', type: 'structure_or_tag' },
            ],
          }),
        ],
      }),
    );
    const commands = text(files, '/ModCommands.java');
    expect(commands).toContain('IntegerArgument.integer(1, 16)');
    expect(commands).toContain('IntegerArgumentType.getInteger(context, "count")');
    expect(commands).toContain('TimeArgument.time(0)');
    expect(commands).toContain('ResourceOrTagArgument.resourceOrTag(Registries.STRUCTURE)');
    expect(commands).not.toContain('NO_STRUCTURE');
    expect(commands).toContain(
      '.requires(Commands.hasPermission(new PermissionCheck.Require(Permissions.COMMANDS_GAMEMASTER)))',
    );
    expect(commands).not.toContain('LEVEL_');
  });

  it('registers one fluid a liquid and copies the fluid Mixin for a water-like one (C17, C19)', () => {
    const fluid = (behaves: string): JsonObject => ({
      format: 1,
      behaves_like: behaves,
    });
    const { files } = generateJavaProject(
      input({ fluids: [definition('fluid', 'brine', fluid('water'))] }),
    );
    const paths = files.map((file) => file.path);
    expect(paths).toContain('src/main/java/msm_test/fluid/ModFluid.java');
    expect(paths).not.toContain('src/main/java/msm_test/fluid/ModFlowingFluid.java');
    expect(text(files, '/fluid/FluidRegistry.java')).toContain(
      '.dispensed(DispenseBehaviorIds.FILLED_BUCKET)',
    );
    const mixin = text(files, '/msm/mixin/EntityFluidMixin.java');
    expect(mixin).toContain('package msm_test.msm.mixin;');
    const config = JSON.parse(text(files, 'src/main/resources/msm_test.mixins.json')) as {
      mixins: string[];
      package: string;
    };
    expect(config).toMatchObject({ mixins: ['EntityFluidMixin'], package: 'msm_test.msm.mixin' });
    // A fluid that behaves like neither needs no Mixin.
    const plain = generateJavaProject(
      input({ fluids: [definition('fluid', 'syrup', fluid('none'))] }),
    );
    expect(plain.files.some((file) => file.path.includes('/msm/mixin/'))).toBe(false);
    expect(plain.files.some((file) => file.path.endsWith('.mixins.json'))).toBe(false);
  });
});

interface McdocType {
  kind?: string;
  path?: string;
  fields?: McdocField[];
}

interface McdocField {
  kind: string;
  key?: unknown;
  optional?: boolean;
  attributes?: { name: string }[];
  type?: McdocType;
}

/**
 * The fields of a struct current on 26.4, as `[key, required|optional]`: fields with an `until`
 * attribute are gone, spreads are followed.
 */
function currentFields(
  mcdoc: Record<string, McdocType>,
  struct: McdocType | undefined,
): [string, string][] {
  const resolved = struct?.kind === 'reference' ? mcdoc[struct.path ?? ''] : struct;
  const out: [string, string][] = [];
  for (const field of resolved?.fields ?? []) {
    if ((field.attributes ?? []).some((a) => a.name === 'until')) continue;
    if (field.kind === 'spread') out.push(...currentFields(mcdoc, field.type));
    else if (typeof field.key === 'string') {
      out.push([field.key, field.optional === true ? 'optional' : 'required']);
    }
  }
  return out;
}
