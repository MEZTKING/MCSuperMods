/**
 * The client batch in the 26.3 eject (ADR 0142 D10 as amended; B1014): the runtime classes copied
 * under `msm/` (`runtime-copies.ts`), block displays (`displays.ts`), a fluid's own fog and a
 * portal's own overlay (`client-batch.ts`, `portals.ts`), and the `set_variant` and
 * `play_block_animation` actions, from the runtime's GameTest definitions in
 * `engine-mod/src/gametest/resources/msm/msm_test/`.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DefinitionInput, JavaProjectInput, JsonObject } from '@msm/plugin-api';
import {
  copiedText,
  generateJavaProject as generate,
  RUNTIME_CLIENT_SOURCES,
  RUNTIME_PACKAGE,
} from '@msm/target-java-project/internals';
import { describe, expect, it } from 'vitest';
import { seams } from '../../src/java-project/seams';

/** The shared generator with 26.3's seams, as `loadJavaProject` makes it (ADR 0157 D1). */
const generateJavaProject = (input: JavaProjectInput) => generate(input, seams);

const here = dirname(fileURLToPath(import.meta.url));
const gametest = join(here, '../../../../../engine-mod/src/gametest/resources/msm/msm_test');

async function definition(
  folder: string,
  name: string,
  change?: (json: JsonObject) => void,
): Promise<DefinitionInput> {
  const json = JSON.parse(
    await readFile(join(gametest, folder, `${name}.json`), 'utf8'),
  ) as JsonObject;
  change?.(json);
  return { id: `msm_test:${name}`, path: `msm/msm_test/${folder}/${name}.json`, definition: json };
}

function input(lists: Partial<JavaProjectInput>): JavaProjectInput {
  return {
    modId: 'msm_test',
    javaPackage: 'msm_test',
    modClassName: 'MsmTestMod',
    blocks: [],
    items: [],
    entities: [],
    geckolib: true,
    ...lists,
  };
}

const DISPLAYS = [
  'display_fan',
  'display_items_alone',
  'display_lid',
  'display_machine',
  'display_pedestal',
  'display_shelf',
  'display_spinner',
];

async function kitchenSink(): Promise<Map<string, string>> {
  const blocks = await Promise.all([
    definition('block', 'machine_grinder'),
    ...DISPLAYS.map((name) =>
      definition('block', name, (json) => {
        if (name !== 'display_lid') return;
        json.events = {
          'msm_test:lid': {
            actions: [{ type: 'play_block_animation', animation: 'open' }, { type: 'set_variant' }],
          },
        };
        (json.components as JsonObject)['msm:on_interact'] = { event: 'msm_test:lid' };
      }),
    ),
    definition('block', 'portal_basic'),
    definition('block', 'portal_travel_own_overlay'),
    definition('block', 'portal_travel_own_tint'),
  ]);
  const entities = [
    await definition('entity', 'vb_coloured', (json) => {
      json.events = {
        'msm_test:recolour': {
          actions: [{ type: 'set_variant' }, { type: 'set_variant', variant: 'red' }],
        },
      };
      (json.components as JsonObject)['msm:on_interact'] = { event: 'msm_test:recolour' };
    }),
  ];
  const fluids = [await definition('fluid', 'fog_tinted')];
  const { files } = generateJavaProject(
    input({ blocks, entities, fluids } as Partial<JavaProjectInput>),
  );
  return new Map(files.map((file) => [file.path, file.contents]));
}

describe('the client batch in the eject (B1014)', () => {
  it('copies runtime classes with only the package, the class map, the edits and the mod id changed', () => {
    const path = 'registry/display/DisplaySync.java';
    const runtime = RUNTIME_CLIENT_SOURCES[path] as string;
    const copy = copiedText(path, 'my_mod', 'my_mod');
    expect(copy.split('\n')[0]).toMatch(
      /^\/\/ Copied by MCSuperMods from its runtime \(msm_runtime /,
    );
    expect(copy.split('\n').slice(1).join('\n')).toBe(
      runtime.replaceAll(`${RUNTIME_PACKAGE}.`, 'my_mod.msm.'),
    );
    expect(copiedText('registry/display/BlockAnimPayload.java', 'p', 'my_mod')).not.toMatch(
      /\bmsm_runtime\b(?! \d)/,
    );
    expect(() =>
      copiedText(path, 'p', 'm', { edits: [['no such text in the runtime', '']] }),
    ).toThrow('the runtime no longer has');
    expect(() =>
      copiedText(path, 'p', 'm', { cuts: [{ start: 'no such start', end: '}', to: '' }] }),
    ).toThrow('the runtime no longer has');
  });

  it('writes the displays, the fog, the overlay and the two actions, with no msm_runtime id', async () => {
    const files = await kitchenSink();
    const text = (path: string): string => {
      const contents = files.get(`src/main/java/msm_test/${path}`);
      if (contents === undefined) throw new Error(`no ${path}`);
      return contents;
    };
    for (const [path, contents] of files) {
      expect(contents, path).not.toContain('msm_runtime:');
      expect(contents, path).not.toContain('dev.mcsupermods.runtime');
    }
    // Displays: the runtime's warnings, the shown items, an own block entity for a model alone.
    const displays = text('block/ModDisplays.java');
    expect(displays).toContain(
      'msm_test:display_items_alone: components: msm:display: items need msm:container or msm:machine, whose slots they show; nothing is shown',
    );
    expect(displays).toContain("item slot 7 is past the block's 3 slot(s); it is not shown");
    expect(displays).toContain(
      'display -> List.of(display.items().get(0), display.items().get(1))',
    );
    expect(displays).not.toContain('ModBlocks.DISPLAY_ITEMS_ALONE');
    expect(text('block/DisplayFanBlockEntity.java')).toContain(
      'public class DisplayFanBlockEntity extends MsmDisplayBlockEntity {',
    );
    expect(text('block/DisplayFanBlock.java')).toContain('implements EntityBlock');
    expect(text('block/StorageBlockEntity.java')).toContain(
      'this.display = DisplaySync.of(state);',
    );
    const blockDisplays = text('msm/registry/display/BlockDisplays.java');
    expect(blockDisplays).toContain('public static void register(List<Entry> entries) {');
    expect(blockDisplays).not.toContain('LoadReport');
    expect(text('msm/registry/display/BlockAnimPayload.java')).toContain(
      'Identifier.fromNamespaceAndPath(MsmRuntime.MOD_ID, "block_anim_v1")',
    );
    expect(text('MsmTestMod.java')).toContain('ModDisplays.register();');
    // The client entrypoint: displays, the fog table and the portal overlay.
    const client = text('client/MsmTestModClient.java');
    expect(client).toContain('BlockEntityClient.init();');
    expect(client).toContain('FluidFogTable.build(FluidRegistry.registered(), Map.ofEntries(');
    expect(client).toContain('PortalClient.init();');
    // The one client Mixin, in its own config.
    expect(
      JSON.parse(files.get('src/main/resources/msm_test.client.mixins.json') as string),
    ).toEqual({
      client: ['FogRendererMixin'],
      compatibilityLevel: 'JAVA_25',
      injectors: { defaultRequire: 1 },
      minVersion: '0.8',
      package: 'msm_test.msm.client.fog',
      required: true,
    });
    // The actions.
    expect(text('block/DisplayLidBlock.java')).toContain(
      'ModelActions.playBlockAnimation(OWNER, level, base, "open");',
    );
    const mob = text('entity/VbColouredEntity.java');
    expect(mob).toContain('implements GeoEntity, VariantMob {');
    expect(mob).toContain('ModelActions.setVariant(OWNER, entity, "red");');
    expect(mob).toContain('public boolean chooseVariant(String id) {');
    expect(text('entity/VariantMob.java')).toContain('boolean chooseVariant(String id);');
  });

  it('writes held items, the bow pose, variant looks and sizes, and the emitters (B1014b)', async () => {
    const entities = await Promise.all(
      ['hi_geo_aimer', 'hi_archer', 'em_smoker', 'em_wizard', 'vm_golem'].map((name) =>
        definition('entity', name),
      ),
    );
    const items = await Promise.all(['em_star', 'em_wand'].map((name) => definition('item', name)));
    const { files: list } = generateJavaProject(input({ entities, items }));
    const files = new Map(list.map((file) => [file.path, file.contents]));
    const text = (path: string): string => {
      const contents = files.get(`src/main/java/msm_test/${path}`);
      if (contents === undefined) throw new Error(`no ${path}`);
      return contents;
    };
    for (const [path, contents] of files) {
      expect(contents, path).not.toContain('msm_runtime:');
      expect(contents, path).not.toContain('dev.mcsupermods.runtime');
    }
    // Held items: the runtime's MobHeldItems, given first at spawn.
    const aimer = text('entity/HiGeoAimerEntity.java');
    expect(aimer).toContain('MobHeldItems.equip(this, ');
    expect(text('msm/registry/mob/MobHeldItems.java')).toContain(
      'public static void equip(Mob body, Identifier owner, ClientComponents.HeldItems items, HolderLookup.Provider registries) {',
    );
    // The bow pose: the launcher goal, the msm_aim controller and the model's aim pose.
    expect(aimer).toContain('new MobLauncherGoal<>(this, ');
    expect(aimer).toContain('MobAim.AIM_CONTROLLER');
    expect(text('entity/MobAim.java')).toContain('public static boolean aiming(Mob mob) {');
    expect(text('msm/client/mob/AimPose.java')).toContain('package msm_test.msm.client.mob;');
    // Variants: their own model, animations and size.
    const golem = text('entity/VmGolemEntity.java');
    expect(golem).toContain('VARIANT_GEOMETRY');
    expect(golem).toContain('VARIANT_SCALES');
    expect(golem).toContain('"variant_scale"');
    expect(golem).toContain('AttributeModifier.Operation.ADD_MULTIPLIED_TOTAL');
    // Emitters: the mob's particles, the held item's and the throwable's trail.
    const sources = text('msm/client/emitter/EmitterSources.java');
    expect(sources).toContain('ModEntities.EM_SMOKER');
    expect(sources).toContain('ModItems.EM_WAND');
    expect(sources).toContain('ModItems.EM_STAR');
    expect(text('msm/client/emitter/EmitterClient.java')).not.toContain('EntityDefinition');
    expect(text('client/MsmTestModClient.java')).toContain('EmitterClient.init();');
  });

  it('refuses a display on a type without a block entity', async () => {
    const block = await definition('block', 'display_pedestal', (json) => {
      json.type = 'slab';
    });
    expect(() => generateJavaProject(input({ blocks: [block] }))).toThrow(
      "msm:display is not allowed on type 'slab'",
    );
  });
});
