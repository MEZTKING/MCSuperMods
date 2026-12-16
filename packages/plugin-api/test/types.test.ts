import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  BedrockBlockEntityKind,
  BedrockBlockState,
  BedrockBlockTables,
  BedrockFacts,
  BlockFacts,
  BlockRename,
  BlockStateRows,
  BlockStateTable,
  BuildingBlockLeftOutReason,
  BuildingFacts,
  ChunkerConsoleFacts,
  ClientArmRotation,
  ClientFacts,
  ClientFluidFog,
  ClientPortalCurve,
  ClientScreenBarSource,
  CommandArgumentFacts,
  CommandFacts,
  CommandFormName,
  CommandFragmentName,
  ControlFacts,
  ConversionBlockEntityLoss,
  ConversionCopyFix,
  ConversionFacts,
  ConversionNeverCarried,
  ConversionPlayerLoss,
  DataFolderKey,
  DataFormName,
  DefinitionInput,
  DesignerBiome,
  DesignerClimateTable,
  DesignerNamedBiome,
  DesignerOre,
  DesignerSeaThresholds,
  DevFacts,
  DimensionHeightFacts,
  DispenseBehaviourFacts,
  DispenseBehaviourTypeFacts,
  Element,
  ElementKind,
  ElementPatch,
  ElementPatchOrigin,
  EndDesignerFacts,
  EntityFacts,
  ExpansionInput,
  ExpansionResult,
  Exporter,
  ExporterInput,
  ExporterOption,
  FabricFacts,
  FixedPlacementShapeFacts,
  FluidTagFacts,
  FuelFacts,
  FunctionRouteCommandFormName,
  GameCategory,
  GameRuleFacts,
  GameRuleKindName,
  GeckolibFacts,
  GeneratedFile,
  HorizontalMap,
  ItemCombatFacts,
  ItemFacts,
  JavaProjectGenerator,
  JavaProjectInput,
  Json,
  JsonObject,
  LegacyBlockEntityCase,
  LegacyBlockEntityFacts,
  LightFacts,
  MaybePromise,
  MigrationChange,
  MigrationDetail,
  MigrationDetailOp,
  MigrationInGameCheck,
  MigrationReport,
  MigrationReverse,
  MinecraftLandFamily,
  MobLifeFacts,
  ModrinthFileFacts,
  NetherDesignerFacts,
  OutputFile,
  OutputMergeMode,
  PackFolderRename,
  PackHistory,
  PackHistoryRelease,
  PaperFacts,
  ParticleFacts,
  PlaceTemplateFacts,
  PlantOffsetFacts,
  PlantSoilFacts,
  PluginContributions,
  PluginSearchData,
  PluginSelection,
  PreviewFacts,
  Problem,
  Project,
  ProjectExpander,
  ProjectStarter,
  ProjectValidator,
  RedstoneAttachedCarrier,
  RedstoneAttachedFace,
  RedstoneAttachedFacts,
  RedstoneAttachedKind,
  RedstoneAttachedKindFacts,
  RedstoneAttachedOutcome,
  RedstoneAttachedPartFacts,
  RedstoneAttachedPlace,
  RedstoneButtonFacts,
  RedstoneCauseEventPair,
  RedstoneChangeCause,
  RedstoneComparatorSensorReading,
  RedstoneFacts,
  RedstoneFluidFlowFacts,
  RedstoneFluidSpreadFacts,
  RedstoneItemFrameAction,
  RedstoneItemFrameActionFacts,
  RedstoneItemFrameHandFacts,
  RedstonePartFamily,
  RedstonePistonFacts,
  RedstonePriorityFacts,
  RedstonePriorityRule,
  RedstoneProjectPushFacts,
  RedstonePullOutcome,
  RedstonePushOutcome,
  RedstonePushSweepFacts,
  RedstoneQuasiConnectivityFacts,
  RedstoneQuasiConnectivityWake,
  RedstoneQuasiWakeCause,
  RedstoneResonanceFacts,
  RedstoneStepCadenceFacts,
  RedstoneStickingFacts,
  RedstoneThingFacts,
  RedstoneTorchBurnoutFacts,
  RedstoneVibrationDampenerFacts,
  RedstoneVibrationEventFacts,
  RedstoneVibrationFacts,
  RemoveElementChange,
  RenameElementChange,
  ResourceFolderKey,
  RuntimeKeyFacts,
  SaveFolderLayout,
  ScoreboardFacts,
  SearchBehaviour,
  SearchEntryContribution,
  SearchQuestionHint,
  SearchWordGroup,
  SetValueChange,
  ShapeBox,
  SoundSetFacts,
  SoundTypeFacts,
  StarterGameInfo,
  StateField,
  StatFacts,
  StatFormatName,
  SurfaceFacts,
  Target,
  TargetChange,
  TargetChangeArea,
  TargetChangeCandidate,
  TargetChangeHandling,
  TargetChangeSet,
  TargetChangeSource,
  TargetChangeWhat,
  TargetChannel,
  TargetFacts,
  TerrainPreviewApproximatePart,
  TerrainPreviewFacts,
  TradeSoundFacts,
  UnsetValueChange,
  ValidationInput,
  ValidationRegistry,
  VanillaDispenseBehaviourFacts,
  VanillaFileChanges,
  VanillaPairFacts,
  VanillaTradeSetFacts,
  VehicleFacts,
  VersionedDataFolderKey,
  VibrationEventName,
  WorldDesignerFacts,
  WorldFacts,
  WorldgenFacts,
} from '../src/index';
import { testTarget } from './target-fixture';

describe('IR and output types', () => {
  it('parameterises Element by its data', () => {
    expectTypeOf<Element<{ a: number }>>().toHaveProperty('data');
    expectTypeOf<Element<{ a: number }>['data']>().toEqualTypeOf<{ a: number }>();
    expectTypeOf<Element['data']>().toEqualTypeOf<Json>();
  });

  it('accepts a Project literal', () => {
    const project: Project = {
      formatVersion: 1,
      name: 'Example',
      namespaces: [
        {
          name: 'example',
          elements: [
            {
              formatVersion: 1,
              id: 'example:ruby',
              kind: 'minecraft:recipe',
              data: { type: 'minecraft:crafting_shaped' },
              meta: { createdAt: '2026-11-04T00:00:00.000Z', tags: ['gems'] },
            },
          ],
          assets: [{ path: 'textures/item/ruby.png', mediaType: 'image/png' }],
        },
      ],
      targets: ['mc-example'],
      plugins: ['msm.example'],
      settings: { strict: true },
    };
    expectTypeOf(project).toEqualTypeOf<Project>();
  });

  it('accepts bytes and JSON as OutputFile contents', () => {
    const bytes: OutputFile = {
      path: 'a.png',
      contents: new Uint8Array([1]),
      layer: 'resourcepack',
    };
    const json: OutputFile = { path: 'a.json', contents: { a: [1, 'b', null] }, layer: 'datapack' };
    expectTypeOf(bytes.contents).toEqualTypeOf<Uint8Array | Json>();
    expectTypeOf(json).toEqualTypeOf<OutputFile>();
  });

  it('keeps fabric and geckolib optional on Target', () => {
    expectTypeOf<Target['fabric']>().toEqualTypeOf<FabricFacts | undefined>();
    expectTypeOf<Target['geckolib']>().toEqualTypeOf<GeckolibFacts | undefined>();
  });
});

describe('0.2.0 additions', () => {
  it('adds an optional schema to OutputFile', () => {
    expectTypeOf<OutputFile['schema']>().toEqualTypeOf<string | undefined>();
    const file: OutputFile = {
      path: 'assets/example/models/ruby.json',
      contents: { parent: 'minecraft:block/cube_all' },
      layer: 'resourcepack',
      schema: '::java::assets::model::Model',
    };
    expectTypeOf(file).toEqualTypeOf<OutputFile>();
  });

  it('adds optional defaultData, hiddenPaths and previewKind to ElementKind', () => {
    expectTypeOf<ElementKind<{ a: number }>['defaultData']>().toEqualTypeOf<
      { a: number } | undefined
    >();
    expectTypeOf<ElementKind['defaultData']>().toEqualTypeOf<Json | undefined>();
    expectTypeOf<ElementKind['hiddenPaths']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<ElementKind['previewKind']>().toEqualTypeOf<string | undefined>();
    const kind: ElementKind = {
      id: 'minecraft:pack_mcmeta',
      schema: '::java::pack::Pack',
      folder: 'pack',
      defaultData: { pack: { description: '' } },
      hiddenPaths: ['/pack/pack_format'],
      lower: () => [],
    };
    expectTypeOf(kind).toEqualTypeOf<ElementKind>();
  });

  it('adds an optional per-target defaultDataFor to ElementKind (1.0.0, ADR 0036 D8)', () => {
    expectTypeOf<ElementKind['defaultDataFor']>().toEqualTypeOf<
      ((target: TargetFacts) => MaybePromise<Json>) | undefined
    >();
    const kind: ElementKind = {
      id: 'minecraft:worldgen/noise_settings',
      schema: '::java::data::worldgen::noise_settings::NoiseGeneratorSettings',
      folder: 'worldgen/noise_settings',
      defaultData: { sea_level: 63 },
      defaultDataFor: (target) => ({ sea_level: target.worldgen.featureSteps.length }),
      lower: () => [],
    };
    const asyncKind: ElementKind = { ...kind, defaultDataFor: async () => ({}) };
    expectTypeOf(kind).toEqualTypeOf<ElementKind>();
    expectTypeOf(asyncKind).toEqualTypeOf<ElementKind>();
  });

  it('adds an optional file to Problem', () => {
    expectTypeOf<Problem['file']>().toEqualTypeOf<string | undefined>();
  });

  it('requires export meta on ExporterInput', () => {
    expectTypeOf<ExporterInput['meta']>().toEqualTypeOf<{
      msmVersion: string;
      plugins: string[];
    }>();
  });

  it('requires resource folder names on Target', () => {
    expectTypeOf<ResourceFolderKey>().toEqualTypeOf<
      | 'model'
      | 'block_definition'
      | 'item_definition'
      | 'lang'
      | 'sounds_file'
      | 'textures'
      | 'atlases'
      | 'font'
    >();
    expectTypeOf<Target['folders']['resource']>().toEqualTypeOf<
      Readonly<Record<ResourceFolderKey, string>>
    >();
    expectTypeOf<Target>().toHaveProperty('folders');
  });
});

describe('0.3.0 additions', () => {
  it('adds an optional language to OutputFile', () => {
    expectTypeOf<OutputFile['language']>().toEqualTypeOf<string | undefined>();
    const file: OutputFile = {
      path: 'data/example/function/greet.mcfunction',
      contents: new TextEncoder().encode('say hello\n'),
      layer: 'datapack',
      language: 'mcfunction',
    };
    expectTypeOf(file).toEqualTypeOf<OutputFile>();
  });

  it('adds an optional range to Problem', () => {
    expectTypeOf<Problem['range']>().toEqualTypeOf<{ start: number; end: number } | undefined>();
    const problem: Problem = {
      severity: 'error',
      code: 'example.parse',
      message: 'Expected a float.',
      elementId: 'example:greet',
      path: '/lines/0',
      range: { start: 4, end: 9 },
    };
    expectTypeOf(problem).toEqualTypeOf<Problem>();
  });

  it('requires data folder names on Target', () => {
    expectTypeOf<DataFolderKey>().toEqualTypeOf<
      | 'recipe'
      | 'loot_table'
      | 'advancement'
      | 'predicate'
      | 'item_modifier'
      | 'function'
      | 'tags'
      | 'enchantment'
      | 'damage_type'
      | 'dimension_type'
      | 'chat_type'
      | 'jukebox_song'
      | 'banner_pattern'
      | 'painting_variant'
      | 'trim_material'
      | 'trim_pattern'
      | 'dialog'
      | 'structure'
      | 'dimension'
      | 'worldgen'
      | 'villager_trade'
      | 'trade_set'
      | 'wolf_variant'
      | 'cat_variant'
      | 'pig_variant'
      | 'cow_variant'
      | 'chicken_variant'
      | 'frog_variant'
      | 'zombie_nautilus_variant'
      | 'wolf_sound_variant'
      | 'cat_sound_variant'
      | 'pig_sound_variant'
      | 'cow_sound_variant'
      | 'chicken_sound_variant'
      | 'instrument'
      | 'enchantment_provider'
      | 'trial_spawner'
      | 'timeline'
      | 'world_clock'
      | 'decorated_pot_pattern'
      | 'block_transformer'
      | 'test_environment'
      | 'test_instance'
      | 'sulfur_cube_archetype'
      | 'context_int_provider'
      | 'context_float_provider'
    >();
    expectTypeOf<Target['folders']['data']>().toEqualTypeOf<
      Readonly<Record<DataFolderKey, string>>
    >();
    expectTypeOf<Target['folders']>().toEqualTypeOf<{
      resource: Readonly<Record<ResourceFolderKey, string>>;
      data: Readonly<Record<DataFolderKey, string>>;
      // Since 1.49.0 (ADR 0149 D4).
      dataSince?: Readonly<Partial<Record<VersionedDataFolderKey, string>>>;
      // Since 1.54.0 (ADR 0158 A4).
      dataRenamed?: Readonly<Record<string, string>>;
    }>();
  });
});

describe('0.5.0 additions', () => {
  it('adds an optional registry to ElementKind', () => {
    expectTypeOf<ElementKind['registry']>().toEqualTypeOf<string | undefined>();
    const kind: ElementKind = {
      id: 'minecraft:structure_template',
      schema: 'msm:structure_template',
      folder: 'structure',
      registry: 'structure',
      lower: () => [],
    };
    expectTypeOf(kind).toEqualTypeOf<ElementKind>();
  });

  it('types project validators', () => {
    expectTypeOf<ProjectValidator['kinds']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<ProjectValidator['validate']>().parameter(0).toEqualTypeOf<ValidationInput>();
    expectTypeOf<ProjectValidator['validate']>().returns.toEqualTypeOf<MaybePromise<Problem[]>>();
    expectTypeOf<ValidationInput['elements']>().toEqualTypeOf<readonly Element[]>();
    expectTypeOf<ValidationInput['target']>().toEqualTypeOf<TargetFacts>();
    expectTypeOf<ValidationInput['registry']>().toEqualTypeOf<ValidationRegistry>();
    expectTypeOf<ValidationRegistry['ids']>().returns.toEqualTypeOf<readonly string[]>();
    expectTypeOf<PluginContributions['validators']>().toEqualTypeOf<
      ProjectValidator[] | undefined
    >();
    const validator: ProjectValidator = {
      id: 'msm.example.empty',
      kinds: ['minecraft:recipe'],
      validate: ({ elements, registry }) =>
        elements.length === 0 && !registry.has('recipe', 'example:a')
          ? [{ severity: 'info', code: 'example.empty', message: 'Nothing to check.' }]
          : [],
    };
    expectTypeOf(validator).toEqualTypeOf<ProjectValidator>();
  });

  it('requires a data version and worldgen facts on Target', () => {
    expectTypeOf<Target['dataVersion']>().toEqualTypeOf<number>();
    expectTypeOf<Target['worldgen']>().toEqualTypeOf<WorldgenFacts>();
    expectTypeOf<WorldgenFacts['featureSteps']>().toEqualTypeOf<readonly string[]>();
  });
});

describe('0.6.0 additions', () => {
  it('adds an optional merge mode to OutputFile', () => {
    expectTypeOf<OutputFile['merge']>().toEqualTypeOf<OutputMergeMode | undefined>();
    expectTypeOf<OutputMergeMode>().toEqualTypeOf<'tag' | 'object'>();
    const file: OutputFile = {
      path: 'data/example/tags/block/a.json',
      contents: { values: [] },
      layer: 'datapack',
      merge: 'tag',
    };
    expectTypeOf(file).toEqualTypeOf<OutputFile>();
  });

  it('adds exporter options', () => {
    expectTypeOf<Exporter['options']>().toEqualTypeOf<ExporterOption[] | undefined>();
    expectTypeOf<ExporterInput['options']>().toEqualTypeOf<Record<string, Json>>();
    expectTypeOf<ExporterOption['type']>().toEqualTypeOf<'boolean'>();
    expectTypeOf<ExporterOption['default']>().toEqualTypeOf<boolean>();
    expectTypeOf<ExporterOption['description']>().toEqualTypeOf<string | undefined>();
  });

  it('types the Fabric facts of a target', () => {
    expectTypeOf<FabricFacts>().toEqualTypeOf<{
      loader: string;
      api: string;
      loom: string;
      minecraftDependency: string;
      gradle: string;
      apiModrinth?: ModrinthFileFacts;
    }>();
  });
});

describe('0.7.0 additions', () => {
  it('types the GeckoLib facts of a target', () => {
    expectTypeOf<GeckolibFacts>().toEqualTypeOf<{
      version: string;
      modId: string;
      dependency: string;
      fileName: string;
      url: string;
      sha512: string;
      modrinthVersionId?: string;
    }>();
  });
});

describe('0.8.0 additions', () => {
  it('types the Java project generator', () => {
    expectTypeOf<DefinitionInput>().toEqualTypeOf<{
      id: string;
      path: string;
      definition: JsonObject;
    }>();
    expectTypeOf<GeneratedFile>().toEqualTypeOf<{ path: string; contents: string }>();
    expectTypeOf<JavaProjectInput>().toEqualTypeOf<{
      modId: string;
      javaPackage: string;
      modClassName: string;
      blocks: DefinitionInput[];
      items: DefinitionInput[];
      entities: DefinitionInput[];
      effects?: DefinitionInput[];
      soundEvents?: string[];
      biomeAdditions?: DefinitionInput[];
      lootAdditions?: DefinitionInput[];
      potions?: DefinitionInput[];
      particles?: DefinitionInput[];
      commands?: DefinitionInput[];
      creativeTabs?: DefinitionInput[];
      vanillaBlockRules?: DefinitionInput[];
      villagerProfessions?: DefinitionInput[];
      fluids?: DefinitionInput[];
      villagerTypes?: DefinitionInput[];
      gameRules?: DefinitionInput[];
      stats?: DefinitionInput[];
      screens?: DefinitionInput[];
      geckolib: boolean;
    }>();
    expectTypeOf<JavaProjectGenerator['generate']>().toEqualTypeOf<
      (input: JavaProjectInput) => GeneratedFile[]
    >();
    expectTypeOf<Target['javaProject']>().toEqualTypeOf<JavaProjectGenerator | undefined>();
  });

  it('carries optional block facts on a target (1.10.0)', () => {
    expectTypeOf<TargetFacts['blocks']>().toEqualTypeOf<BlockFacts | undefined>();
    expectTypeOf<BlockFacts['setTypes']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<BlockFacts['woodTypes']>().toEqualTypeOf<readonly string[]>();
    const facts: BlockFacts = { setTypes: ['wood', 'iron'], woodTypes: ['oak'] };
    expect(facts.setTypes).toContain('iron');
    // A 1.9.0-shaped target without block facts stays assignable.
    expect(testTarget.blocks).toBeUndefined();
  });

  it('carries optional entity facts on a target (1.11.0)', () => {
    expectTypeOf<TargetFacts['entities']>().toEqualTypeOf<EntityFacts | undefined>();
    expectTypeOf<EntityFacts['projectileItems']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<EntityFacts['saddleTag']>().toEqualTypeOf<string>();
    const facts: EntityFacts = {
      projectileItems: ['minecraft:arrow', 'minecraft:snowball'],
      saddleTag: 'minecraft:can_equip_saddle',
    };
    expect(facts.projectileItems).toContain('minecraft:arrow');
    // A 1.10.0-shaped target without entity facts stays assignable.
    expect(testTarget.entities).toBeUndefined();
  });

  it('carries optional container and machine block facts (1.12.0)', () => {
    expectTypeOf<BlockFacts['containerSounds']>().toEqualTypeOf<
      { open: string; close: string } | undefined
    >();
    expectTypeOf<BlockFacts['machineRecipeTypes']>().toEqualTypeOf<readonly string[] | undefined>();
    const facts: BlockFacts = {
      setTypes: ['wood'],
      woodTypes: ['oak'],
      containerSounds: {
        open: 'minecraft:block.barrel.open',
        close: 'minecraft:block.barrel.close',
      },
      machineRecipeTypes: ['minecraft:smelting'],
    };
    expect(facts.machineRecipeTypes).toContain('minecraft:smelting');
    // A 1.11.0-shaped block facts object without them stays assignable.
    const older: BlockFacts = { setTypes: ['wood'], woodTypes: ['oak'] };
    expect(older.containerSounds).toBeUndefined();
    expect(older.machineRecipeTypes).toBeUndefined();
  });

  it('carries optional portal block facts (1.13.0)', () => {
    expectTypeOf<BlockFacts['portal']>().toEqualTypeOf<
      | { ambientSound: string; travelSound: string; triggerSound: string; particle: string }
      | undefined
    >();
    const facts: BlockFacts = {
      setTypes: ['wood'],
      woodTypes: ['oak'],
      portal: {
        ambientSound: 'minecraft:block.portal.ambient',
        travelSound: 'minecraft:block.portal.travel',
        triggerSound: 'minecraft:block.portal.trigger',
        particle: 'minecraft:portal',
      },
    };
    expect(facts.portal?.particle).toBe('minecraft:portal');
    // A 1.12.0-shaped block facts object without them stays assignable.
    const older: BlockFacts = { setTypes: ['wood'], woodTypes: ['oak'] };
    expect(older.portal).toBeUndefined();
  });

  it('carries optional particle facts on a target (1.14.0)', () => {
    expectTypeOf<TargetFacts['particles']>().toEqualTypeOf<ParticleFacts | undefined>();
    expectTypeOf<ParticleFacts['withOptions']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<ParticleFacts['descriptionFolder']>().toEqualTypeOf<string>();
    expectTypeOf<ParticleFacts['textureFolder']>().toEqualTypeOf<string>();
    const facts: ParticleFacts = {
      withOptions: ['minecraft:dust', 'minecraft:block'],
      descriptionFolder: 'particles',
      textureFolder: 'particle',
    };
    expect(facts.withOptions).toContain('minecraft:dust');
    // A 1.13.0-shaped target without particle facts stays assignable.
    expect(testTarget.particles).toBeUndefined();
  });

  it('carries optional dev facts on a target (1.15.0)', () => {
    expectTypeOf<TargetFacts['dev']>().toEqualTypeOf<DevFacts | undefined>();
    expectTypeOf<DevFacts['worldDataFolders']>().toEqualTypeOf<readonly string[]>();
    const facts: DevFacts = {
      gameRules: {
        advanceTime: 'advance_time',
        advanceWeather: 'advance_weather',
        spawnMobs: 'spawn_mobs',
        keepInventory: 'keep_inventory',
      },
      worldDataFolders: ['dimension_type', 'worldgen/biome'],
    };
    expect(facts.gameRules.keepInventory).toBe('keep_inventory');
    // A 1.14.0-shaped target without dev facts stays assignable.
    expect(testTarget.dev).toBeUndefined();
  });

  it('carries optional control and vehicle facts on a target (1.16.0)', () => {
    expectTypeOf<TargetFacts['controls']>().toEqualTypeOf<ControlFacts | undefined>();
    expectTypeOf<TargetFacts['vehicles']>().toEqualTypeOf<VehicleFacts | undefined>();
    expectTypeOf<ControlFacts['runtimeKeys']>().toEqualTypeOf<RuntimeKeyFacts>();
    expectTypeOf<ControlFacts['vanillaKeys']>().toEqualTypeOf<Readonly<Record<string, string>>>();
    expectTypeOf<ControlFacts['keyboardNamesByCode']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<VehicleFacts['maxSpeed']>().toEqualTypeOf<number>();
    const controls: ControlFacts = {
      keyNames: ['key.keyboard.a', 'key.keyboard.r', 'key.keyboard.unknown', 'key.mouse.left'],
      unboundKey: 'key.keyboard.unknown',
      vanillaKeys: { 'key.left': 'key.keyboard.a', 'key.debug.reloadChunk': 'key.keyboard.a' },
      vanillaCombinations: ['key.debug.reloadChunk'],
      keyboardNamesByCode: [
        'key.keyboard.unknown',
        'key.keyboard.unknown',
        'key.keyboard.unknown',
        'key.keyboard.unknown',
        'key.keyboard.a',
      ],
      mouseNamesByCode: ['key.mouse.0', 'key.mouse.left'],
      runtimeKeys: {
        fire: 'key.keyboard.b',
        second: 'key.keyboard.v',
        horn: 'key.keyboard.h',
        descend: 'key.keyboard.left.alt',
      },
    };
    const vehicles: VehicleFacts = { modes: ['ground', 'air'], maxSpeed: 3 };
    expect(controls.keyboardNamesByCode[4]).toBe('key.keyboard.a');
    expect(vehicles.maxSpeed).toBe(3);
    // A 1.15.0-shaped target without control or vehicle facts stays assignable.
    expect(testTarget.controls).toBeUndefined();
    expect(testTarget.vehicles).toBeUndefined();
  });

  it("carries vanilla's optional feature order in the worldgen facts (1.17.0)", () => {
    expectTypeOf<WorldgenFacts['vanillaFeatureOrder']>().toEqualTypeOf<
      Readonly<Record<string, readonly string[]>> | undefined
    >();
    const worldgen: WorldgenFacts = {
      featureSteps: ['underground_ores', 'vegetal_decoration'],
      vanillaFeatureOrder: {
        underground_ores: ['minecraft:ore_dirt', 'minecraft:ore_gravel'],
        vegetal_decoration: [],
      },
    };
    expect(worldgen.vanillaFeatureOrder?.underground_ores?.[1]).toBe('minecraft:ore_gravel');
    // A 1.16.0-shaped target without the order stays assignable.
    expect(testTarget.worldgen.vanillaFeatureOrder).toBeUndefined();
  });

  it('carries optional dimension height and environment attribute facts (1.18.0)', () => {
    expectTypeOf<WorldgenFacts['dimensionHeight']>().toEqualTypeOf<
      DimensionHeightFacts | undefined
    >();
    expectTypeOf<WorldgenFacts['environmentAttributes']>().toEqualTypeOf<
      readonly string[] | undefined
    >();
    const worldgen: WorldgenFacts = {
      featureSteps: [],
      dimensionHeight: { minY: -2032, maxY: 2031, step: 16 },
      environmentAttributes: ['minecraft:visual/fog_color', 'minecraft:visual/sky_color'],
    };
    expect(worldgen.dimensionHeight?.step).toBe(16);
    expect(worldgen.environmentAttributes).toContain('minecraft:visual/sky_color');
    // A 1.17.0-shaped target without them stays assignable.
    expect(testTarget.worldgen.dimensionHeight).toBeUndefined();
    expect(testTarget.worldgen.environmentAttributes).toBeUndefined();
  });

  it('carries optional bed, dye, stem, model template and torch facts on blocks (1.17.0)', () => {
    expectTypeOf<BlockFacts['bedRules']>().toEqualTypeOf<
      Readonly<Record<string, string>> | undefined
    >();
    expectTypeOf<BlockFacts['dyeColours']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<BlockFacts['stemTags']>().toEqualTypeOf<
      { soil: string; fruitSoil: string } | undefined
    >();
    expectTypeOf<BlockFacts['modelTemplates']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<BlockFacts['defaultTorchParticle']>().toEqualTypeOf<string | undefined>();
    const facts: BlockFacts = {
      setTypes: ['wood'],
      woodTypes: ['oak'],
      bedRules: { bed: 'minecraft:gameplay/bed_rule' },
      dyeColours: ['white', 'black'],
      stemTags: { soil: 'minecraft:soil_tag', fruitSoil: 'minecraft:fruit_tag' },
      modelTemplates: ['minecraft:block/template_torch'],
      defaultTorchParticle: 'minecraft:flame',
    };
    expect(facts.bedRules?.bed).toBe('minecraft:gameplay/bed_rule');
    // A 1.16.0-shaped block facts object without them stays assignable.
    const older: BlockFacts = { setTypes: [], woodTypes: [] };
    expect(older.modelTemplates).toBeUndefined();
  });

  it('carries optional fluid facts on blocks (1.18.0)', () => {
    expectTypeOf<BlockFacts['fluidModel']>().toEqualTypeOf<
      'two_fluids' | 'one_fluid' | undefined
    >();
    expectTypeOf<BlockFacts['fluidTags']>().toEqualTypeOf<FluidTagFacts | undefined>();
    expectTypeOf<FluidTagFacts['water']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<FluidTagFacts['lava']>().toEqualTypeOf<readonly string[]>();
    const facts: BlockFacts = {
      setTypes: [],
      woodTypes: [],
      fluidModel: 'one_fluid',
      fluidTags: { water: ['minecraft:water', 'minecraft:swimmable'], lava: ['minecraft:lava'] },
    };
    expect(facts.fluidTags?.water).toContain('minecraft:swimmable');
    // @ts-expect-error: only the two liquid models exist.
    const wrong: BlockFacts = { setTypes: [], woodTypes: [], fluidModel: 'three_fluids' };
    expect(wrong.fluidModel).toBe('three_fluids');
    // A 1.17.0-shaped block facts object without them stays assignable.
    const older: BlockFacts = { setTypes: [], woodTypes: [] };
    expect(older.fluidModel).toBeUndefined();
    expect(older.fluidTags).toBeUndefined();
  });

  it('carries optional sound, pair and plant soil facts on blocks (1.19.0)', () => {
    expectTypeOf<BlockFacts['soundTypes']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<BlockFacts['soundModel']>().toEqualTypeOf<
      'sound_type' | 'block_sound_set' | undefined
    >();
    expectTypeOf<BlockFacts['vanillaPairs']>().toEqualTypeOf<VanillaPairFacts | undefined>();
    expectTypeOf<VanillaPairFacts['strip']>().toEqualTypeOf<Readonly<Record<string, string>>>();
    expectTypeOf<BlockFacts['plantSoils']>().toEqualTypeOf<PlantSoilFacts | undefined>();
    expectTypeOf<PlantSoilFacts['cane']>().toEqualTypeOf<string>();
    expectTypeOf<BlockFacts['soundSetEvents']>().toEqualTypeOf<
      Readonly<Record<string, SoundSetFacts>> | undefined
    >();
    expectTypeOf<SoundSetFacts['break']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<SoundSetFacts['volume']>().toEqualTypeOf<number>();
    const facts: BlockFacts = {
      setTypes: [],
      woodTypes: [],
      soundTypes: ['stone', 'wood'],
      soundModel: 'block_sound_set',
      soundSetEvents: {
        cactus_flower: {
          break: 'minecraft:block.cactus_flower.break',
          place: 'minecraft:block.cactus_flower.place',
          volume: 1,
          pitch: 1,
        },
      },
      vanillaPairs: {
        strip: { 'minecraft:oak_log': 'minecraft:stripped_oak_log' },
        flatten: { 'minecraft:dirt': 'minecraft:dirt_path' },
        till: { 'minecraft:dirt': 'minecraft:farmland' },
        wax: { 'minecraft:copper_block': 'minecraft:waxed_copper_block' },
        age: { 'minecraft:copper_block': 'minecraft:exposed_copper' },
      },
      plantSoils: {
        cane: 'minecraft:supports_sugar_cane',
        caneWater: 'minecraft:supports_sugar_cane_adjacently',
        cactus: 'minecraft:supports_cactus',
        cactusFlower: 'minecraft:support_override_cactus_flower',
        bamboo: 'minecraft:supports_bamboo',
        bigDripleaf: 'minecraft:supports_big_dripleaf',
        smallDripleaf: 'minecraft:supports_small_dripleaf',
        notKelp: 'minecraft:cannot_support_kelp',
        caveVines: 'minecraft:cave_vines',
      },
    };
    expect(facts.vanillaPairs?.strip['minecraft:oak_log']).toBe('minecraft:stripped_oak_log');
    // @ts-expect-error: only the two sound models exist.
    const wrong: BlockFacts = { setTypes: [], woodTypes: [], soundModel: 'sound_event' };
    expect(wrong.soundModel).toBe('sound_event');
    // A 1.18.0-shaped block facts object without them stays assignable.
    const older: BlockFacts = { setTypes: [], woodTypes: [] };
    expect(older.soundTypes).toBeUndefined();
    expect(older.soundModel).toBeUndefined();
    expect(older.vanillaPairs).toBeUndefined();
    expect(older.plantSoils).toBeUndefined();
    expect(older.soundSetEvents).toBeUndefined();
  });

  it('carries optional trade, job site and trade set facts on entities (1.18.0)', () => {
    expectTypeOf<EntityFacts['tradeSounds']>().toEqualTypeOf<TradeSoundFacts | undefined>();
    expectTypeOf<EntityFacts['vanillaJobSites']>().toEqualTypeOf<
      Readonly<Record<string, readonly string[]>> | undefined
    >();
    expectTypeOf<EntityFacts['vanillaTradeSets']>().toEqualTypeOf<
      Readonly<Record<string, VanillaTradeSetFacts>> | undefined
    >();
    expectTypeOf<VanillaTradeSetFacts['villagerOnly']>().toEqualTypeOf<boolean>();
    const facts: EntityFacts = {
      projectileItems: [],
      saddleTag: 'minecraft:can_equip_saddle',
      tradeSounds: {
        yes: 'minecraft:entity.villager.yes',
        no: 'minecraft:entity.villager.no',
        trading: 'minecraft:entity.villager.trade',
      },
      vanillaJobSites: { 'minecraft:librarian': ['minecraft:lectern'] },
      vanillaTradeSets: {
        'minecraft:cartographer/level_2': { trades: 8, villagerOnlyTrades: 7, villagerOnly: true },
      },
    };
    expect(facts.vanillaJobSites?.['minecraft:librarian']).toEqual(['minecraft:lectern']);
    expect(facts.vanillaTradeSets?.['minecraft:cartographer/level_2']?.villagerOnly).toBe(true);
    // A 1.17.0-shaped entity facts object without them stays assignable.
    const older: EntityFacts = { projectileItems: [], saddleTag: 'minecraft:can_equip_saddle' };
    expect(older.tradeSounds).toBeUndefined();
    expect(testTarget.entities?.vanillaTradeSets).toBeUndefined();
  });

  it('carries villager type, cauldron, key-only argument, game rule and stat facts (1.20.0)', () => {
    expectTypeOf<EntityFacts['villagerTypes']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<BlockFacts['cauldrons']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<CommandArgumentFacts['keyOnly']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<TargetFacts['gameRules']>().toEqualTypeOf<GameRuleFacts | undefined>();
    expectTypeOf<GameRuleFacts['kinds']>().toEqualTypeOf<readonly GameRuleKindName[]>();
    expectTypeOf<TargetFacts['stats']>().toEqualTypeOf<StatFacts | undefined>();
    expectTypeOf<StatFacts['formats']>().toEqualTypeOf<readonly StatFormatName[]>();
    expectTypeOf<JavaProjectInput['vanillaBlockRules']>().toEqualTypeOf<
      DefinitionInput[] | undefined
    >();
    for (const key of [
      'villagerProfessions',
      'fluids',
      'villagerTypes',
      'gameRules',
      'stats',
    ] as const) {
      expectTypeOf<JavaProjectInput[typeof key]>().toEqualTypeOf<DefinitionInput[] | undefined>();
    }
    const entities: EntityFacts = {
      projectileItems: [],
      saddleTag: 'minecraft:can_equip_saddle',
      villagerTypes: ['desert', 'plains'],
    };
    const blocks: BlockFacts = { setTypes: [], woodTypes: [], cauldrons: ['minecraft:cauldron'] };
    const structure: CommandArgumentFacts = {
      parser: 'minecraft:resource_key',
      properties: { registry: 'minecraft:worldgen/structure' },
      keyOnly: true,
    };
    const gameRules: GameRuleFacts = {
      kinds: ['boolean', 'integer'],
      categories: ['player', 'misc'],
      vanillaNames: ['keep_inventory'],
    };
    const stats: StatFacts = {
      formats: ['default', 'distance', 'time'],
      criterionPrefix: 'minecraft.custom:',
      vanillaCustomStats: ['jump'],
    };
    expect(entities.villagerTypes).toContain('plains');
    expect(blocks.cauldrons).toEqual(['minecraft:cauldron']);
    expect(structure.keyOnly).toBe(true);
    expect(gameRules.kinds).toHaveLength(2);
    expect(stats.criterionPrefix).toBe('minecraft.custom:');
    // @ts-expect-error: a game rule holds only vanilla's two kinds of value.
    const wrongKind: GameRuleFacts = { kinds: ['float'], categories: [], vanillaNames: [] };
    expect(wrongKind.kinds).toEqual(['float']);
    const wrongFormat: StatFacts = {
      // @ts-expect-error: a statistic has only vanilla's three formatters.
      formats: ['percent'],
      criterionPrefix: '',
      vanillaCustomStats: [],
    };
    expect(wrongFormat.formats).toEqual(['percent']);
    // 1.19.0-shaped facts without them stay assignable.
    const older: EntityFacts = { projectileItems: [], saddleTag: 'minecraft:can_equip_saddle' };
    expect(older.villagerTypes).toBeUndefined();
    expect(testTarget.gameRules).toBeUndefined();
    expect(testTarget.stats).toBeUndefined();
  });

  it('carries the live world generation preview facts (1.21.0)', () => {
    expectTypeOf<WorldgenFacts['terrainPreview']>().toEqualTypeOf<
      TerrainPreviewFacts | undefined
    >();
    expectTypeOf<TerrainPreviewFacts['approximate']>().toEqualTypeOf<
      readonly TerrainPreviewApproximatePart[]
    >();
    const worldgen: WorldgenFacts = {
      featureSteps: ['raw_generation'],
      terrainPreview: {
        dataFolders: ['dimension_type', 'worldgen/noise_settings'],
        approximate: ['end'],
      },
    };
    expect(worldgen.terrainPreview?.dataFolders).toContain('dimension_type');
    const wrongPart: TerrainPreviewFacts = {
      dataFolders: [],
      // @ts-expect-error: only the biome layout and the End can be approximate.
      approximate: ['carvers'],
    };
    expect(wrongPart.approximate).toEqual(['carvers']);
    // 1.20.0-shaped worldgen facts without it stay assignable.
    expect(testTarget.worldgen.terrainPreview).toBeUndefined();
  });

  it('carries world, scoreboard and command form facts (1.22.0)', () => {
    expectTypeOf<TargetFacts['worlds']>().toEqualTypeOf<WorldFacts | undefined>();
    expectTypeOf<TargetFacts['scoreboard']>().toEqualTypeOf<ScoreboardFacts | undefined>();
    expectTypeOf<WorldFacts['fixedPlacementShape']>().toEqualTypeOf<FixedPlacementShapeFacts>();
    expectTypeOf<WorldFacts['endLikeSettings']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<CommandFacts['forms']>().toEqualTypeOf<
      Readonly<Record<CommandFormName, string>> | undefined
    >();
    const worlds: WorldFacts = {
      structurePlacements: ['minecraft:dimension_origin'],
      voidBiome: 'minecraft:the_void',
      floatingIslandsSettings: 'minecraft:floating_islands',
      fixedPlacementShape: { type: 'minecraft:fixed_placement', minPositions: 1 },
      firstJoinCriterion: 'minecraft:tick',
    };
    expect(worlds.endLikeSettings).toBeUndefined();
    const scoreboard: ScoreboardFacts = {
      criteria: ['dummy'],
      statTypes: ['mined'],
      displaySlots: ['list', 'sidebar', 'below_name', 'sidebar.team.red'],
      renderTypes: ['integer', 'hearts'],
      numberFormats: ['blank', 'fixed', 'styled'],
      teamColours: ['red'],
      nameTagVisibility: ['always'],
      collisionRules: ['always'],
      deathMessageVisibility: ['always'],
    };
    expect(scoreboard.displaySlots).toContain('sidebar.team.red');
    const partial: Partial<Record<CommandFormName, string>> = {
      team_join: 'team join <team> <members>',
    };
    expect(partial.team_join).toContain('<team>');
    // @ts-expect-error: forms are keyed by the documented names only.
    const wrongForm: Partial<Record<CommandFormName, string>> = { team_rename: '' };
    expect(wrongForm).toBeDefined();
    // 1.21.0-shaped targets and command facts without them stay assignable.
    const older: CommandFacts = { vanillaNames: [], argumentTypes: {} };
    expect(older.forms).toBeUndefined();
    expect(testTarget.worlds).toBeUndefined();
    expect(testTarget.scoreboard).toBeUndefined();
  });

  it('carries optional command facts on a target (1.17.0)', () => {
    expectTypeOf<TargetFacts['commands']>().toEqualTypeOf<CommandFacts | undefined>();
    expectTypeOf<CommandFacts['vanillaNames']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<CommandFacts['argumentTypes']>().toEqualTypeOf<
      Readonly<Record<string, CommandArgumentFacts>>
    >();
    expectTypeOf<CommandArgumentFacts['properties']>().toEqualTypeOf<
      Readonly<Record<string, string>> | undefined
    >();
    const commands: CommandFacts = {
      vanillaNames: ['give', 'tp'],
      argumentTypes: {
        integer: { parser: 'brigadier:integer' },
        player: { parser: 'minecraft:entity', properties: { amount: 'single', type: 'players' } },
      },
    };
    expect(commands.argumentTypes.player?.properties?.type).toBe('players');
    // A 1.16.0-shaped target without command facts stays assignable.
    expect(testTarget.commands).toBeUndefined();
  });

  it('types project expanders and element patches (1.15.0)', async () => {
    expectTypeOf<PluginContributions['projectExpanders']>().toEqualTypeOf<
      ProjectExpander[] | undefined
    >();
    expectTypeOf<ProjectExpander['kinds']>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<ProjectExpander['expand']>().parameter(0).toEqualTypeOf<ExpansionInput>();
    expectTypeOf<ProjectExpander['expand']>().returns.toEqualTypeOf<
      MaybePromise<ExpansionResult>
    >();
    expectTypeOf<ElementPatch['path']>().toEqualTypeOf<readonly (string | number)[]>();
    expectTypeOf<ElementPatch['value']>().toEqualTypeOf<Json>();
    const expander: ProjectExpander = {
      id: 'test.expander',
      kinds: ['test:book'],
      expand: async ({ elements }) => ({
        patches: elements
          .filter((element) => element.kind === 'test:block')
          .map((element) => ({
            elementId: element.id,
            path: ['events', 0],
            value: { actions: [] },
            origin: { elementId: 'test:book', pointer: '/rules/0' },
          })),
        problems: [],
      }),
    };
    const result = await expander.expand({
      elements: [
        {
          formatVersion: 1,
          id: 'test:a',
          kind: 'test:block',
          data: {},
          meta: { createdAt: '2026-11-14T00:00:00.000Z' },
        },
      ],
      target: testTarget,
    });
    expect(result.patches).toEqual([
      {
        elementId: 'test:a',
        path: ['events', 0],
        value: { actions: [] },
        origin: { elementId: 'test:book', pointer: '/rules/0' },
      },
    ]);
    // A 1.14.0-shaped contributions object without expanders stays assignable.
    const older: PluginContributions = { validators: [] };
    expect(older.projectExpanders).toBeUndefined();
  });

  it('keeps a 1.17.0-shaped JavaProjectInput assignable (commands and creative tabs are optional, 1.18.0)', () => {
    const input: JavaProjectInput = {
      modId: 'm',
      javaPackage: 'a.b',
      modClassName: 'M',
      blocks: [],
      items: [],
      entities: [],
      particles: [],
      geckolib: false,
    };
    expect(input.commands).toBeUndefined();
    expect(input.creativeTabs).toBeUndefined();
    const withBoth: JavaProjectInput = {
      ...input,
      commands: [{ id: 'ns:hello', path: 'msm/ns/command/hello.json', definition: {} }],
      creativeTabs: [{ id: 'ns:tab', path: 'msm/ns/creative_tab/tab.json', definition: {} }],
    };
    expect(withBoth.commands).toHaveLength(1);
    expect(withBoth.creativeTabs).toHaveLength(1);
    expectTypeOf<JavaProjectInput['commands']>().toEqualTypeOf<DefinitionInput[] | undefined>();
    expectTypeOf<JavaProjectInput['creativeTabs']>().toEqualTypeOf<DefinitionInput[] | undefined>();
  });

  it('keeps a 1.8.0-shaped JavaProjectInput assignable (potions is optional, 1.9.0)', () => {
    const input: JavaProjectInput = {
      modId: 'm',
      javaPackage: 'a.b',
      modClassName: 'M',
      blocks: [],
      items: [],
      entities: [],
      biomeAdditions: [],
      lootAdditions: [],
      geckolib: false,
    };
    expect(input.potions).toBeUndefined();
    const withPotions: JavaProjectInput = {
      ...input,
      potions: [{ id: 'ns:a', path: 'msm/ns/potion/a.json', definition: {} }],
    };
    expect(withPotions.potions).toHaveLength(1);
    expectTypeOf<JavaProjectInput['potions']>().toEqualTypeOf<DefinitionInput[] | undefined>();
  });

  it('keeps a 1.7.0-shaped JavaProjectInput assignable (additions are optional, 1.8.0)', () => {
    const input: JavaProjectInput = {
      modId: 'm',
      javaPackage: 'a.b',
      modClassName: 'M',
      blocks: [],
      items: [],
      entities: [],
      soundEvents: ['ns:key'],
      geckolib: false,
    };
    expect(input.biomeAdditions).toBeUndefined();
    expect(input.lootAdditions).toBeUndefined();
    const withAdditions: JavaProjectInput = {
      ...input,
      biomeAdditions: [{ id: 'ns:a', path: 'msm/ns/biome_addition/a.json', definition: {} }],
      lootAdditions: [{ id: 'ns:b', path: 'msm/ns/loot_addition/b.json', definition: {} }],
    };
    expect(withAdditions.biomeAdditions).toHaveLength(1);
    expect(withAdditions.lootAdditions).toHaveLength(1);
  });

  it('keeps a 1.6.0-shaped JavaProjectInput assignable (soundEvents is optional, 1.7.0)', () => {
    const input: JavaProjectInput = {
      modId: 'm',
      javaPackage: 'a.b',
      modClassName: 'M',
      blocks: [],
      items: [],
      entities: [],
      geckolib: false,
    };
    expect(input.soundEvents).toBeUndefined();
    const withSounds: JavaProjectInput = { ...input, soundEvents: ['ns:key'] };
    expect(withSounds.soundEvents).toEqual(['ns:key']);
  });

  it('keeps a 1.5.0-shaped JavaProjectInput assignable (effects is optional, 1.6.0)', () => {
    const legacy = {
      modId: 'm',
      javaPackage: 'p',
      modClassName: 'M',
      blocks: [],
      items: [],
      entities: [],
      geckolib: false,
    } satisfies JavaProjectInput;
    const withEffects: JavaProjectInput = { ...legacy, effects: [] };
    expect(legacy).not.toHaveProperty('effects');
    expect(withEffects.effects).toEqual([]);
  });

  it('accepts a pure generator', () => {
    const generator: JavaProjectGenerator = {
      generate: (input) => [{ path: `src/main/java/${input.modClassName}.java`, contents: '' }],
    };
    expectTypeOf(generator.generate).returns.toEqualTypeOf<GeneratedFile[]>();
  });
});

describe('1.0.0 additions', () => {
  it('splits target facts from target hooks', () => {
    expectTypeOf<Target>().toExtend<TargetFacts>();
    expectTypeOf<TargetFacts>().not.toHaveProperty('migrateFrom');
    expectTypeOf<TargetFacts>().not.toHaveProperty('javaProject');
    expectTypeOf<TargetFacts['channel']>().toEqualTypeOf<TargetChannel>();
    expectTypeOf<TargetChannel>().toEqualTypeOf<'release' | 'snapshot'>();
    expectTypeOf<Target['migrateFrom']>().toEqualTypeOf<
      ((previous: Target, project: Project) => MigrationReport) | undefined
    >();
    const target: Target = { ...testTarget, migrateFrom: () => ({ changes: [], problems: [] }) };
    const facts: TargetFacts = target;
    expect(facts.channel).toBe('release');
  });

  it('gives plugin-facing functions the target facts', () => {
    expectTypeOf<ElementKind['lower']>().parameter(1).toEqualTypeOf<TargetFacts>();
    expectTypeOf<ExporterInput['target']>().toEqualTypeOf<Target>();
  });

  it('accepts kinds and validators that return Promises', async () => {
    expectTypeOf<MaybePromise<number>>().toEqualTypeOf<number | Promise<number>>();
    expectTypeOf<ElementKind['lower']>().returns.toEqualTypeOf<MaybePromise<OutputFile[]>>();
    const kind: ElementKind = {
      id: 'example:async',
      schema: '::example::Async',
      folder: 'async',
      lower: async (element, target) => [
        { path: `${target.id}/${element.id}.json`, contents: element.data, layer: 'datapack' },
      ],
    };
    const validator: ProjectValidator = {
      id: 'example.async',
      kinds: ['example:async'],
      validate: async () => [],
    };
    const element: Element = {
      formatVersion: 1,
      id: 'example:a',
      kind: 'example:async',
      data: {},
      meta: { createdAt: '2026-11-05T00:00:00.000Z' },
    };
    expect(await kind.lower(element, testTarget)).toEqual([
      { path: 'mc-test/example:a.json', contents: {}, layer: 'datapack' },
    ]);
    expect(
      await validator.validate({
        elements: [element],
        target: testTarget,
        registry: { has: () => false, ids: () => [] },
      }),
    ).toEqual([]);
  });

  it('adds optional data and kind to migration changes', () => {
    expectTypeOf<MigrationChange['data']>().toEqualTypeOf<Json | undefined>();
    expectTypeOf<MigrationChange['kind']>().toEqualTypeOf<'update' | 'remove' | undefined>();
    const change: MigrationChange = {
      elementId: 'example:a',
      description: 'Replaced a removed id.',
      kind: 'update',
      data: { a: 1 },
    };
    expectTypeOf(change).toEqualTypeOf<MigrationChange>();
  });
  it('types lazy search data on contributions (1.23.0)', async () => {
    expectTypeOf<NonNullable<PluginContributions['searchData']>>().returns.toEqualTypeOf<
      MaybePromise<PluginSearchData>
    >();
    expectTypeOf<SearchWordGroup['misspellings']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<SearchBehaviour['flows']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<SearchBehaviour['appliesTo']>().toEqualTypeOf<
      ('item' | 'block' | 'mob' | 'vehicle')[]
    >();
    expectTypeOf<SearchEntryContribution['opens']['type']>().toEqualTypeOf<
      'starter' | 'template' | 'example' | 'kind' | 'command'
    >();
    expectTypeOf<SearchQuestionHint['role']>().toEqualTypeOf<
      'name' | 'main-colour' | 'main-number' | undefined
    >();
    const data: PluginSearchData = {
      vocabulary: { words: [{ idea: 'sword', same: ['blade'] }], colours: [] },
      behaviours: [],
      entries: [],
      keywords: { ruby_block: ['gem block'] },
      questions: { weapon: { name: { role: 'name' } } },
    };
    const contributions: PluginContributions = { searchData: async () => data };
    expect(await contributions.searchData?.()).toBe(data);
    // A 1.22.0-shaped contributions object without search data stays assignable.
    const older: PluginContributions = { commands: [] };
    expect(older.searchData).toBeUndefined();
  });
  it('types the lazily loaded Java generator on a target (1.24.0)', async () => {
    expectTypeOf<Target['loadJavaProject']>().toEqualTypeOf<
      (() => Promise<JavaProjectGenerator>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadJavaProject');
    // The generator itself keeps its synchronous shape.
    expectTypeOf<JavaProjectGenerator['generate']>().returns.toEqualTypeOf<GeneratedFile[]>();
    const generator: JavaProjectGenerator = { generate: () => [] };
    const target: Target = { ...testTarget, loadJavaProject: async () => generator };
    expect(await target.loadJavaProject?.()).toBe(generator);
    // A 1.23.0-shaped target with a synchronous generator only stays assignable.
    const older: Target = { ...testTarget, javaProject: generator };
    expect(older.loadJavaProject).toBeUndefined();
  });
  it('types the dye colour values on target facts (1.25.0)', () => {
    expectTypeOf<TargetFacts['dyes']>().toEqualTypeOf<
      Readonly<Record<string, string>> | undefined
    >();
    const facts: TargetFacts = { ...testTarget, dyes: { white: '#f9fffe', black: '#1d1d21' } };
    expect(facts.dyes?.white).toBe('#f9fffe');
    // A 1.24.0-shaped target without the values stays assignable.
    const older: TargetFacts = { ...testTarget };
    expect(older.dyes).toBeUndefined();
  });
  it('names the Rules and game kit line forms (1.26.0)', () => {
    const names: CommandFormName[] = [
      'if_entity',
      'if_score_run',
      'set_world_spawn',
      'spawn_point',
      'set_fire',
      'run_function',
      'in_run',
      'as_at_if_predicate_run',
      'if_score_if_score_run',
      'score_remove',
      'teleport',
      'dialog_show',
    ];
    const forms: Partial<Record<CommandFormName, string>> = {
      if_entity: 'execute if entity <entities>',
      teleport: 'tp <entities> <x> <y> <z>',
    };
    expect(names).toHaveLength(12);
    expect(forms.teleport).toBe('tp <entities> <x> <y> <z>');
  });
  it('adds the community game types: starters, criteria, rules, forms (1.27.0)', () => {
    expectTypeOf<ProjectStarter['game']>().toEqualTypeOf<StarterGameInfo | undefined>();
    expectTypeOf<GameCategory>().toEqualTypeOf<
      | 'survival'
      | 'battle'
      | 'team'
      | 'minigame'
      | 'party'
      | 'chase'
      | 'creative'
      | 'course'
      | 'economy'
    >();
    const game: StarterGameInfo = { category: 'chase', players: [2, 10] };
    expect(game.players[0]).toBe(2);
    expectTypeOf<ScoreboardFacts['teamCriteria']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<ScoreboardFacts['customStatCriteria']>().toEqualTypeOf<
      readonly string[] | undefined
    >();
    expectTypeOf<GameRuleFacts['forGames']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<CommandFacts['fragments']>().toEqualTypeOf<
      Readonly<Record<CommandFragmentName, string>> | undefined
    >();
    expectTypeOf<TargetFacts['dataForms']>().toEqualTypeOf<
      Readonly<Record<DataFormName, Json>> | undefined
    >();
    const names: CommandFormName[] = [
      'attribute_base_set',
      'attribute_modifier_add',
      'trigger_set',
      'time_query_gametime',
      'function_with_storage',
      'on_attacker_run',
      'if_items_run',
      'score_operation',
      'item_modify_entity',
      'clear',
      'fill',
      'summon_trader',
    ];
    expect(names).toHaveLength(12);
    // Older targets, and the test target, leave every 1.27.0 fact out.
    const older: TargetFacts = { ...testTarget };
    expect(older.dataForms).toBeUndefined();
    expect(older.scoreboard?.teamCriteria).toBeUndefined();
  });

  it("adds batch 3's forms, fragments and data forms (1.34.0)", () => {
    const forms: CommandFormName[] = [
      'fill_replace',
      'clear_all',
      'effect_give_infinite',
      'return_run',
      'return_value',
      'forceload_add_chunk',
      'forceload_remove_chunk',
      'as_unless_items_run',
      'storage_remove',
    ];
    expect(forms).toHaveLength(9);
    const fragments: CommandFragmentName[] = ['flag_banner', 'menu_item', 'menu_item_predicate'];
    expect(fragments).toHaveLength(3);
    const dataForms: DataFormName[] = [
      'dialog_command_button',
      'dialog_choice_input',
      'dialog_choice_option',
      'dialog_template_button',
    ];
    expect(dataForms).toHaveLength(4);
    // @ts-expect-error: data forms are keyed by the documented names only.
    const wrong: Partial<Record<DataFormName, Json>> = { vote_dialog: {} };
    expect(wrong).toBeDefined();
  });

  it("adds batch 2's forms, fragments and data forms (1.33.0)", () => {
    const forms: CommandFormName[] = [
      'data_merge_block',
      'if_loaded_run',
      'schedule_function',
      'advancement_grant_only',
      'advancement_revoke_from',
      'worldborder_damage_amount',
      'worldborder_damage_buffer',
      'worldborder_warning_time',
      'on_target_run',
      'fill_outline',
      'title_title',
      'title_subtitle',
      'summon_with_data',
      'as_unless_entity_run',
      'as_at_positioned_if_block_align_run',
    ];
    expect(forms).toHaveLength(15);
    const fragments: CommandFragmentName[] = [
      'command_block_entity',
      'command_block_item',
      'command_block_item_conditional',
    ];
    expect(fragments).toHaveLength(3);
    const dataForms: DataFormName[] = [
      'player_has_advancement',
      'player_hurt_by_team',
      'player_killed_by_projectile',
      'player_interacted_with_tagged',
      'player_in_box',
    ];
    expect(dataForms).toHaveLength(5);
    // @ts-expect-error: fragments are keyed by the documented names only.
    const wrong: Partial<Record<CommandFragmentName, string>> = { command_block: '' };
    expect(wrong).toBeDefined();
  });

  it('adds change sets and migration detail (1.29.0)', () => {
    expectTypeOf<Target['previous']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<TargetFacts['changes']>().toEqualTypeOf<TargetChangeSet | undefined>();
    expectTypeOf<TargetChangeSet['changes']>().toEqualTypeOf<TargetChange[]>();
    expectTypeOf<TargetChange['candidate']>().toEqualTypeOf<TargetChangeCandidate | undefined>();
    expectTypeOf<MigrationChange['details']>().toEqualTypeOf<MigrationDetail[] | undefined>();
    expectTypeOf<MigrationReport['inGameChecks']>().toEqualTypeOf<
      MigrationInGameCheck[] | undefined
    >();
    expectTypeOf<MigrationReport['reverses']>().toEqualTypeOf<MigrationReverse[] | undefined>();
    expectTypeOf<MigrationDetailOp>().toEqualTypeOf<'rename-id' | 'drop' | 'move' | 'set'>();
    expectTypeOf<TargetChangeHandling>().toEqualTypeOf<'auto' | 'manual' | 'none'>();
    expectTypeOf<TargetChangeArea>().toEqualTypeOf<
      | 'ids'
      | 'formats'
      | 'commands'
      | 'block-states'
      | 'packs'
      | 'players'
      | 'java'
      | 'vanilla-files'
    >();
    expectTypeOf<TargetChangeSource>().toEqualTypeOf<
      'registries' | 'mcdoc' | 'commands' | 'blocks' | 'version' | 'mcmeta-trees' | 'curated'
    >();
    expectTypeOf<'field-addedRequired'>().toExtend<TargetChangeWhat>();
    expectTypeOf<'file-changed'>().toExtend<TargetChangeWhat>();
    expectTypeOf<TargetChangeCandidate['shape']>().toEqualTypeOf<
      'same' | 'superset' | 'subset' | 'similar' | 'differs' | 'none'
    >();

    const set: TargetChangeSet = {
      from: 'mc-<older>',
      to: 'mc-<newer>',
      refs: {
        from: { mcdoc: 'a'.repeat(40), mcmeta: '<older>' },
        to: { mcdoc: 'b'.repeat(40), mcmeta: '<newer>' },
      },
      changes: [
        {
          id: 'formats:minecraft:resource/worldgen/noise_settings#/default_block',
          area: 'formats',
          what: 'field-removed',
          registry: 'minecraft:resource',
          subject: 'minecraft:resource/worldgen/noise_settings',
          field: '/default_block',
          handling: 'auto',
          source: 'mcdoc',
          inGameCheck: 'Walk in a world made with the mod and look at the ground.',
        },
        {
          id: 'ids:worldgen/feature/old_name',
          area: 'ids',
          what: 'member-removed',
          registry: 'minecraft:worldgen/feature',
          subject: 'minecraft:old_name',
          stillIn: [],
          handling: 'manual',
          source: 'registries',
          candidate: { kind: 'rename', to: 'minecraft:new_name', name: 0.8, shape: 'superset' },
        },
      ],
      additions: { 'ids:block': 3 },
    };
    // The set is plain data: it survives a structured clone (the host posts it to a worker).
    expect(structuredClone(set)).toEqual(set);
    const facts: TargetFacts = { ...testTarget, changes: set };
    expect(facts.changes?.changes).toHaveLength(2);

    const report: MigrationReport = {
      changes: [
        {
          elementId: 'demo:land',
          description: 'Removed the default block.',
          kind: 'update',
          data: { sea_level: 63 },
          details: [
            {
              op: 'drop',
              path: '/default_block',
              before: { Name: 'minecraft:stone' },
              changeId: set.changes[0]?.id ?? '',
            },
            { op: 'move', from: '/a', path: '/b/a', before: 1, after: 1, changeId: 'x' },
          ],
        },
      ],
      problems: [],
      inGameChecks: [
        {
          changeId: set.changes[0]?.id ?? '',
          check: 'Look at the ground.',
          elementIds: ['demo:land'],
        },
      ],
      reverses: [
        {
          elementId: 'demo:land',
          path: '/default_block',
          value: { Name: 'minecraft:stone' },
          afterHash: 'h',
        },
      ],
    };
    expect(report.reverses?.[0]?.path).toBe('/default_block');
    // A hook written against an older API returns a report without any 1.29.0 field.
    const older: MigrationReport = {
      changes: [{ elementId: 'demo:x', description: 'd' }],
      problems: [],
    };
    expect(older.inGameChecks).toBeUndefined();
    expect(older.changes[0]?.details).toBeUndefined();
    // The test target has neither a previous target nor a change set.
    expect((testTarget as Target).previous).toBeUndefined();
    expect(testTarget.changes).toBeUndefined();
  });

  it('adds the vanilla files that changed (1.30.0)', () => {
    expectTypeOf<TargetChangeSet['vanillaFiles']>().toEqualTypeOf<VanillaFileChanges | undefined>();
    expectTypeOf<VanillaFileChanges['moved']>().toEqualTypeOf<Record<string, string>>();
    const files: VanillaFileChanges = {
      from: 'mc-1.0',
      to: 'mc-2.0',
      refs: { from: '1.0', to: '2.0' },
      leftOut: ['data/<namespace>/structure/<path>.nbt'],
      added: ['data/minecraft/recipe/new_block.json'],
      removed: [],
      moved: { 'assets/minecraft/textures/gui/a.png': 'assets/minecraft/textures/gui/b.png' },
      changed: ['data/minecraft/loot_table/chests/simple_dungeon.json'],
    };
    const set: TargetChangeSet = {
      from: 'mc-1.0',
      to: 'mc-2.0',
      refs: { from: { mcdoc: 'a', mcmeta: '1.0' }, to: { mcdoc: 'b', mcmeta: '2.0' } },
      changes: [],
      additions: {},
      vanillaFiles: files,
    };
    expect(set.vanillaFiles?.changed).toHaveLength(1);
    // A set written against 1.29.0 has no file list.
    const older: TargetChangeSet = { ...set };
    delete older.vanillaFiles;
    expect(older.vanillaFiles).toBeUndefined();
  });
});

describe('1.37.0 additions', () => {
  it('types the Paper facts of a target and keeps them optional', () => {
    expectTypeOf<PaperFacts>().toEqualTypeOf<{
      api: string;
      apiVersion: string;
      minBuild: number;
      sha256: string;
    }>();
    expectTypeOf<Target['paper']>().toEqualTypeOf<PaperFacts | undefined>();
  });
});

describe('1.38.0 additions', () => {
  it('types the World designer facts and keeps them optional', () => {
    expectTypeOf<WorldgenFacts['designer']>().toEqualTypeOf<WorldDesignerFacts | undefined>();
    expectTypeOf<WorldDesignerFacts['cellCache']>().toEqualTypeOf<{
      readonly type: string;
    } | null>();
    expectTypeOf<keyof WorldDesignerFacts['minecraftLand']['families']>().toEqualTypeOf<
      'normal' | 'large_biomes' | 'amplified'
    >();
    expectTypeOf<keyof MinecraftLandFamily>().toEqualTypeOf<
      | 'finalDensity'
      | 'preliminarySurfaceLevel'
      | 'chunkSurfaceLevel'
      | 'depth'
      | 'continents'
      | 'erosion'
      | 'ridges'
      | 'temperature'
      | 'vegetation'
    >();
    expectTypeOf<DesignerBiome['kind']>().toEqualTypeOf<
      'land' | 'mountain' | 'ocean' | 'river' | 'beach' | 'cave'
    >();
    expectTypeOf<DesignerBiome['climate']>().toEqualTypeOf<
      'frozen' | 'cold' | 'temperate' | 'warm'
    >();
    expectTypeOf<DesignerOre>().toEqualTypeOf<
      'coal' | 'iron' | 'copper' | 'gold' | 'redstone' | 'lapis' | 'diamond' | 'emerald'
    >();
    expectTypeOf<keyof WorldDesignerFacts['ores']>().toEqualTypeOf<DesignerOre>();
  });
});

describe('1.39.0 additions', () => {
  it('types the client facts and keeps them optional', () => {
    expectTypeOf<TargetFacts['client']>().toEqualTypeOf<ClientFacts | undefined>();
    expectTypeOf<keyof ClientFacts>().toEqualTypeOf<
      'screens' | 'displays' | 'fluidFog' | 'heldItems' | 'emitters' | 'portalOverlay'
    >();
    expectTypeOf<ClientFluidFog>().toEqualTypeOf<'own' | 'none'>();
    expectTypeOf<ClientScreenBarSource>().toEqualTypeOf<'progress' | 'fuel'>();
    expectTypeOf<keyof ClientArmRotation>().toEqualTypeOf<'x' | 'y' | 'z'>();
    expectTypeOf<keyof ClientFacts['heldItems']['aimPose']>().toEqualTypeOf<'right' | 'left'>();
    expectTypeOf<keyof ClientPortalCurve>().toEqualTypeOf<'risePerTick' | 'fallPerTick' | 'max'>();
  });
});

describe('1.40.0 additions', () => {
  it("types the designer's sea thresholds, Nether and End, the last two optional", () => {
    expectTypeOf<
      WorldDesignerFacts['minecraftLand']['seaThresholds']
    >().toEqualTypeOf<DesignerSeaThresholds>();
    expectTypeOf<keyof DesignerSeaThresholds>().toEqualTypeOf<'deepOcean' | 'ocean' | 'coast'>();
    expectTypeOf<WorldDesignerFacts['nether']>().toEqualTypeOf<NetherDesignerFacts | undefined>();
    expectTypeOf<WorldDesignerFacts['end']>().toEqualTypeOf<EndDesignerFacts | undefined>();
    expectTypeOf<keyof NetherDesignerFacts>().toEqualTypeOf<
      'noiseSettings' | 'dimensionType' | 'biomeParameterList' | 'biomes' | 'carvers' | 'climate'
    >();
    expectTypeOf<keyof NetherDesignerFacts['climate']>().toEqualTypeOf<
      'temperature' | 'vegetation'
    >();
    expectTypeOf<
      NetherDesignerFacts['climate']['temperature']
    >().toEqualTypeOf<DesignerClimateTable>();
    expectTypeOf<DesignerClimateTable>().toEqualTypeOf<readonly (readonly [number, number])[]>();
    expectTypeOf<keyof EndDesignerFacts>().toEqualTypeOf<
      | 'noiseSettings'
      | 'dimensionType'
      | 'materialRule'
      | 'middleBiome'
      | 'outerBiomes'
      | 'islands'
      | 'slopedCheese'
      | 'middleRadius'
      | 'outerFrom'
      | 'outerFull'
    >();
    expectTypeOf<EndDesignerFacts['outerBiomes']>().toEqualTypeOf<readonly DesignerNamedBiome[]>();
    expectTypeOf<keyof DesignerNamedBiome>().toEqualTypeOf<'id' | 'name'>();
  });
});

describe('1.41.0 additions', () => {
  it('types the sticking, quasi-connectivity and attached facts and keeps them optional', () => {
    expectTypeOf<RedstonePistonFacts['sticking']>().toEqualTypeOf<
      RedstoneStickingFacts | undefined
    >();
    expectTypeOf<keyof RedstoneStickingFacts>().toEqualTypeOf<
      | 'blocks'
      | 'notTogether'
      | 'immovableNeighbourStopsPush'
      | 'pullsGroundBelow'
      // Since 1.42.0.
      | 'immovableInTheWayStopsPush'
      | 'structureCountsTowardLimit'
      | 'breakingBlocksCount'
      | 'blockedByMovingBlockRetries'
      | 'pullDragsRetractedPistons'
    >();
    expectTypeOf<RedstoneStickingFacts['notTogether']>().toEqualTypeOf<
      readonly (readonly [string, string])[]
    >();
    expectTypeOf<RedstoneQuasiConnectivityFacts['parts']>().toEqualTypeOf<
      readonly RedstonePartFamily[] | undefined
    >();
    expectTypeOf<RedstoneQuasiConnectivityFacts['wakesOn']>().toEqualTypeOf<
      readonly RedstoneQuasiConnectivityWake[] | undefined
    >();
    expectTypeOf<RedstoneQuasiConnectivityWake>().toEqualTypeOf<'neighbour_update'>();
    expectTypeOf<RedstoneFacts['attached']>().toEqualTypeOf<RedstoneAttachedFacts | undefined>();
    expectTypeOf<RedstoneAttachedFace>().toEqualTypeOf<'top' | 'side' | 'bottom'>();
    expectTypeOf<keyof RedstoneAttachedPartFacts>().toEqualTypeOf<
      'faces' | 'drops' | 'dropsAfterTicks'
    >();
    expectTypeOf<RedstoneAttachedFacts['parts']['lever']>().toEqualTypeOf<
      RedstoneAttachedPartFacts | undefined
    >();
  });
});

describe('1.42.0 additions', () => {
  it('types the sweep, the attached outcomes and the spike numbers and keeps them optional', () => {
    expectTypeOf<RedstonePistonFacts['sweep']>().toEqualTypeOf<
      RedstonePushSweepFacts | undefined
    >();
    expectTypeOf<RedstonePushOutcome>().toEqualTypeOf<'moves' | 'breaks' | 'stays'>();
    expectTypeOf<RedstonePullOutcome>().toEqualTypeOf<'moves' | 'stays' | 'pops'>();
    expectTypeOf<keyof RedstoneProjectPushFacts>().toEqualTypeOf<'push' | 'pull' | 'slimePull'>();
    expectTypeOf<RedstonePushSweepFacts['project']>().toEqualTypeOf<
      Readonly<Record<string, RedstoneProjectPushFacts>>
    >();
    expectTypeOf<RedstonePriorityFacts['rules']>().toEqualTypeOf<
      readonly RedstonePriorityRule[] | undefined
    >();
    expectTypeOf<RedstoneTorchBurnoutFacts['windowTicks']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<RedstoneTorchBurnoutFacts['relightsBySelf']>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<RedstoneQuasiConnectivityFacts['wokenBy']>().toEqualTypeOf<
      readonly RedstoneQuasiWakeCause[] | undefined
    >();
    expectTypeOf<RedstoneAttachedPlace>().toEqualTypeOf<
      'top' | 'side' | 'bottom' | 'front' | 'hanging_below'
    >();
    expectTypeOf<RedstoneAttachedCarrier>().toEqualTypeOf<
      'block' | 'slime_block' | 'honey_block'
    >();
    expectTypeOf<RedstoneAttachedOutcome>().toEqualTypeOf<
      'drops' | 'breaks' | 'moves' | 'stays' | 'stops_push'
    >();
    expectTypeOf<RedstoneAttachedFacts['outcomes']>().toEqualTypeOf<
      Readonly<Partial<Record<RedstoneAttachedKind, RedstoneAttachedKindFacts>>> | undefined
    >();
    expectTypeOf<RedstoneAttachedFacts['honeyHoldsParts']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<RedstoneFacts['fluidFlow']>().toEqualTypeOf<RedstoneFluidFlowFacts | undefined>();
    expectTypeOf<RedstoneFluidFlowFacts['water']>().toEqualTypeOf<RedstoneFluidSpreadFacts>();
    expectTypeOf<RedstoneFacts['things']>().toEqualTypeOf<RedstoneThingFacts | undefined>();
    expectTypeOf<RedstoneFacts['vibrations']>().toEqualTypeOf<RedstoneVibrationFacts | undefined>();
    expectTypeOf<RedstoneVibrationFacts['heard']>().toEqualTypeOf<readonly RedstoneChangeCause[]>();
  });
});

describe('1.43.0 additions', () => {
  it("adds the Rules function route's command forms to the form names", () => {
    const forms: FunctionRouteCommandFormName[] = [
      'damage',
      'xp_add_points',
      'xp_add_levels',
      'weather',
      'weather_for',
      'playsound',
      'particle',
      'ride_mount',
      'ride_dismount',
      'setblock_destroy',
      'if_block_run',
      'if_predicate_run',
      'unless_predicate_run',
    ];
    expect(forms).toHaveLength(13);
    expectTypeOf<FunctionRouteCommandFormName>().toMatchTypeOf<CommandFormName>();
    // `forms` stays optional: a target without it cannot lower the game kits or the route.
    expectTypeOf<CommandFacts['forms']>().toEqualTypeOf<
      Readonly<Record<CommandFormName, string>> | undefined
    >();
  });
});

describe('1.44.0 additions', () => {
  it('lets a target load its building facts on first use, outside the plugin-facing facts', async () => {
    expectTypeOf<Target['loadBuildingFacts']>().toEqualTypeOf<
      (() => Promise<BuildingFacts>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadBuildingFacts');
    const facts: BuildingFacts = {
      legacyBlocks: {
        table: { '1:0': 'minecraft:stone' },
        blockEntityCases: [
          {
            ids: [26],
            fields: ['color'],
            states: { '0|14': 'minecraft:red_bed[facing=south,occupied=false,part=foot]' },
          },
          { ids: [144], fields: ['SkullType'], states: {}, properties: { Rot: 'rotation' } },
        ],
        blockEntityIds: {
          Chest: { id: 'minecraft:chest', forms: { Lock: { from: '"key"', to: '{lock:{}}' } } },
          Music: {
            id: null,
            fields: { note: null },
            forms: { note: { from: '3b', to: null, state: 'minecraft:x' } },
          },
        },
      },
      legacyNamedStates: { 'minecraft:stone[variant=granite]': 'minecraft:granite' },
      renames: [{ from: 'minecraft:old', to: null, lastDataVersion: 100 }],
      save: {
        folders: {
          current: { 'minecraft:overworld': { region: 'a/region', entities: 'a/e', poi: 'a/p' } },
          older: { 'minecraft:overworld': { region: 'region', entities: 'e', poi: 'p' } },
          bukkit: {
            'minecraft:the_nether': {
              worldSuffix: '_nether',
              region: 'r',
              entities: 'e',
              poi: 'p',
            },
          },
        },
        oldestDataVersion: 1,
        statusKey: 'Status',
        fullStatus: 'minecraft:full',
        heightmaps: ['WORLD_SURFACE'],
        write: {
          removedFromEverySection: ['SkyLight'],
          removedFromChunk: ['Heightmaps'],
          chunkBytes: { isLightOn: 0 },
          poiSectionsKey: 'Sections',
          poiSectionBytes: { Valid: 0 },
          blockEntitiesKey: 'block_entities',
          entitiesKey: 'Entities',
          blockEntity: { emptyCompounds: ['components'], bytes: { keepPacked: 0 } },
        },
      },
      placeTemplate: {
        maxChunksPerForceload: 256,
        entriesPerPart: 50_000,
        needsLoadedChunks: true,
        rotations: {
          clockwise_90: { x: [0, -1], z: [1, 0] },
          '180': { x: [-1, 0], z: [0, -1] },
          counterclockwise_90: { x: [0, 1], z: [-1, 0] },
        },
        mirrors: { left_right: { x: [1, 0], z: [0, -1] }, front_back: { x: [-1, 0], z: [0, 1] } },
      },
      buildingBlocks: { blocks: ['minecraft:stone'], leftOut: { 'minecraft:sand': 'falls' } },
    };
    const target: Target = { ...testTarget, loadBuildingFacts: async () => facts };
    expect(await target.loadBuildingFacts?.()).toBe(facts);
  });

  it('types the parts of the building facts', () => {
    expectTypeOf<BlockRename['to']>().toEqualTypeOf<string | null>();
    expectTypeOf<LegacyBlockEntityFacts['id']>().toEqualTypeOf<string | null>();
    expectTypeOf<LegacyBlockEntityFacts['fields']>().toEqualTypeOf<
      Readonly<Record<string, string | null>> | undefined
    >();
    expectTypeOf<BuildingFacts['legacyBlocks']['blockEntityCases']>().toEqualTypeOf<
      readonly LegacyBlockEntityCase[]
    >();
    expectTypeOf<HorizontalMap['x']>().toEqualTypeOf<readonly [number, number]>();
    expectTypeOf<SaveFolderLayout[string]['worldSuffix']>().toEqualTypeOf<string | undefined>();
    const reasons: BuildingBlockLeftOutReason[] = [
      'block_entity',
      'glows',
      'falls',
      'needs_support',
      'burns_out',
      'not_obtainable',
    ];
    expect(reasons).toHaveLength(6);
    expectTypeOf<BuildingFacts['buildingBlocks']['leftOut']>().toEqualTypeOf<
      Readonly<Record<string, BuildingBlockLeftOutReason>>
    >();
  });
});

describe('1.45.0 additions', () => {
  it('gives a lowering the place template facts as plain target facts', () => {
    expectTypeOf<TargetFacts['placeTemplate']>().toEqualTypeOf<PlaceTemplateFacts | undefined>();
    expectTypeOf<TargetFacts['placeTemplate']>().toEqualTypeOf<
      BuildingFacts['placeTemplate'] | undefined
    >();
    const placeTemplate: PlaceTemplateFacts = {
      maxChunksPerForceload: 256,
      entriesPerPart: 50_000,
      needsLoadedChunks: true,
      rotations: {
        clockwise_90: { x: [0, -1], z: [1, 0] },
        '180': { x: [-1, 0], z: [0, -1] },
        counterclockwise_90: { x: [0, 1], z: [-1, 0] },
      },
      mirrors: {
        left_right: { x: [1, 0], z: [0, -1] },
        front_back: { x: [-1, 0], z: [0, 1] },
      },
    };
    const facts: TargetFacts = { ...testTarget, placeTemplate };
    expect(facts.placeTemplate).toBe(placeTemplate);
    // Plain data: it survives the copy hosts make of a target's facts.
    expect(structuredClone(facts.placeTemplate)).toEqual(placeTemplate);
    // A target without the facts is still a target.
    const { placeTemplate: _none, ...without } = facts;
    const bare: TargetFacts = without;
    expect(bare.placeTemplate).toBeUndefined();
  });
});

describe('1.46.0 additions', () => {
  const tables: BedrockBlockTables = {
    toBedrock: {
      'minecraft:oak_stairs[facing=east,half=top,waterlogged=true]': {
        name: 'minecraft:oak_stairs',
        states: [
          ['upside_down_bit', 'byte', 1],
          ['weirdo_direction', 'int', 0],
        ],
        layer2: { name: 'minecraft:water', states: [['liquid_depth', 'int', 0]] },
      },
      'minecraft:oak_log[axis=x]': {
        name: 'minecraft:oak_log',
        states: [['pillar_axis', 'string', 'x']],
      },
    },
    toJava: { 'minecraft:oak_log[pillar_axis=x]': 'minecraft:oak_log[axis=x]' },
    blockEntityKinds: [
      {
        id: 'Bed',
        blocks: ['minecraft:bed'],
        fields: ['color'],
        java: { '*|14': 'minecraft:red_bed' },
      },
    ],
  };
  const facts: ConversionFacts = {
    chunker: {
      tag: '9.9.9',
      commit: '0'.repeat(40),
      asset: 'converter.jar',
      url: 'https://example.invalid/converter.jar',
      hosts: ['example.invalid'],
      size: 1,
      sha256: '0'.repeat(64),
      licence: 'MIT',
      copyright: 'Copyright (c) 2099 Example',
      minJava: 17,
      mainClass: 'example.Main',
    },
    formats: {
      java: { format: 'J_NEW', name: 'Java new' },
      javaIsOwn: false,
      copyFixes: ['prune_unfinished_chunks', 'stand_in_blocks'],
      upgradeAfterWrite: true,
      bedrock: { format: 'B_NEW', name: 'Bedrock new' },
      olderJava: [{ format: 'J_OLD', name: 'Java old' }],
      olderBedrock: [],
      input: 'INPUT',
    },
    run: {
      settings: { mapConversion: true, customIdentifiers: false },
      clearedEnvironment: ['JAVA_TOOL_OPTIONS'],
      settingsFileSuffix: '.settings.json',
      catchAll: '$any',
      everyState: '*',
      skippedStatuses: ['empty'],
      console: {
        firstLine: '^From (\\S+) (\\S+) to (\\S+) (\\S+)$',
        progress: '^(\\d+)%$',
        compactionStart: '^Packing$',
        compactionEnd: '^Packed$',
        missing: { block: 'no block (.+)$', entity: 'x', blockEntity: 'y', biome: 'z' },
        lastLine: '^Done$',
        failed: '^Failed$',
        outOfMemory: 'OutOfMemory',
        ignored: '^WARNING: ',
      },
      exit: { done: 0, failed: 1, stopped: 143 },
      heap: { megabytes: 1, worldBytes: 2, largeMegabytes: 3, largeNeedsMemoryBytes: 4 },
      freeSpaceFactor: 3,
      everyChunkLimit: 10,
      sampleSize: 10,
    },
    save: {
      statusKey: 'status',
      biomeStorage: 'blocks',
      remakesOlderBiomes: true,
      chunkerDataVersion: 1,
      dataVersion: 2,
    },
    standIns: {
      blocks: { 'minecraft:new_slab': { to: 'minecraft:old_slab', states: ['type'] } },
      unknownBlock: 'minecraft:stone',
      unknownItem: 'minecraft:paper',
    },
    bedrock: {
      version: [9, 9, 9, 0, 0],
      storageVersions: [10],
      level: {
        name: 'LevelName',
        nameFile: 'levelname.txt',
        version: 'lastOpenedWithVersion',
        storageVersion: 'StorageVersion',
        seed: 'RandomSeed',
        spawn: ['SpawnX', 'SpawnY', 'SpawnZ'],
      },
      dimensions: { 'minecraft:the_nether': 1 },
      sections: { 'minecraft:overworld': { minIndex: -4, count: 24 } },
      tags: {
        data3d: 43,
        version: 44,
        data2d: 45,
        subChunk: 47,
        blockEntity: 49,
        entity: 50,
        legacyVersion: 118,
        other: [],
      },
      chunkVersions: [42],
      subChunk: {
        versions: [9],
        withIndex: [9],
        withoutLayerCount: [],
        shiftedChunkVersions: [],
        shift: 4,
      },
      keys: {
        actorDigest: 'digp',
        actor: 'actorprefix',
        localPlayer: '~local_player',
        players: ['player_'],
        map: 'map_',
        portals: 'portals',
        other: [],
        otherPrefixes: [],
      },
      paletteVersions: { '9.9.9': 1 },
      paletteVersion: 1,
      biomeIds: { 'minecraft:plains': 1 },
      biomesWithoutId: ['minecraft:the_void'],
      fallbackBiome: { id: 1, java: 'minecraft:plains' },
      loadBlockTables: async () => tables,
    },
    leftOut: {
      player: ['ender_chest'],
      blockEntity: ['hive_bees'],
      never: ['entities'],
      carriedEntities: ['minecraft:painting'],
      countedAsAir: ['minecraft:cave_air'],
      becomeAir: ['minecraft:cave_air'],
    },
  };

  it('lets a target load its conversion facts on first use, outside the plugin-facing facts', async () => {
    expectTypeOf<Target['loadConversionFacts']>().toEqualTypeOf<
      (() => Promise<ConversionFacts>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadConversionFacts');
    const target: Target = { ...testTarget, loadConversionFacts: async () => facts };
    expect(await target.loadConversionFacts?.()).toBe(facts);
    // A target without the hook is still a target.
    const bare: Target = testTarget;
    expect(bare.loadConversionFacts).toBeUndefined();
    // The console lines are sources of regular expressions.
    expect(new RegExp(facts.run.console.progress).exec('62%')?.[1]).toBe('62');
  });

  it('types the parts of the conversion facts', async () => {
    expectTypeOf<keyof ConversionFacts>().toEqualTypeOf<
      'chunker' | 'formats' | 'run' | 'save' | 'standIns' | 'bedrock' | 'leftOut'
    >();
    expectTypeOf<ConversionFacts['save']['biomeStorage']>().toEqualTypeOf<'cells' | 'blocks'>();
    expectTypeOf<ConversionFacts['formats']['copyFixes']>().toEqualTypeOf<
      readonly ConversionCopyFix[]
    >();
    expectTypeOf<ChunkerConsoleFacts['missing']>().toEqualTypeOf<
      Readonly<Record<'block' | 'entity' | 'blockEntity' | 'biome', string>>
    >();
    expectTypeOf<BedrockBlockState['states'][number]>().toEqualTypeOf<
      readonly [key: string, type: 'byte' | 'int' | 'string', value: number | string]
    >();
    expectTypeOf<BedrockFacts['loadBlockTables']>().toEqualTypeOf<
      () => Promise<BedrockBlockTables>
    >();
    expectTypeOf<BedrockBlockTables['blockEntityKinds']>().toEqualTypeOf<
      readonly BedrockBlockEntityKind[]
    >();
    const player: ConversionPlayerLoss[] = [
      'other_players',
      'ender_chest',
      'spawn_point',
      'experience',
      'effects',
      'health_and_hunger',
      'map_numbers',
    ];
    const blockEntity: ConversionBlockEntityLoss[] = [
      'hive_bees',
      'vault_key_item',
      'spawner_weighted_list',
      'crossbow_loaded_arrow',
      'loot_table_seed',
      'furnace_recipes_used',
      'custom_data',
      'firework_star_colour',
      'commands_not_translated',
    ];
    const never: ConversionNeverCarried[] = [
      'entities',
      'scoreboard',
      'boss_bars',
      'scheduled_functions',
      'force_loaded_chunks',
      'raids',
      'dragon_fight',
      'advancements_and_statistics',
      'data_packs',
      'structure_knowledge',
      'pending_ticks',
      'inhabited_time',
      'map_scale',
      'map_marks',
    ];
    expect([player.length, blockEntity.length, never.length]).toEqual([7, 9, 14]);
    const loaded = await facts.bedrock.loadBlockTables();
    expect(loaded.toBedrock['minecraft:oak_log[axis=x]']?.states[0]).toEqual([
      'pillar_axis',
      'string',
      'x',
    ]);
    expect(loaded.toBedrock['minecraft:oak_log[axis=x]']?.layer2).toBeUndefined();
  });
});

describe('1.47.0 additions', () => {
  const facts: PreviewFacts = {
    blockStates: {
      shapes: [[], [[0, 0, 0, 16, 16, 16]], [[0, 0, 0, 16, 8, 16]]],
      blocks: {
        'minecraft:stone': {
          properties: [],
          defaultState: 0,
          collision: 1,
          outline: 1,
          lightEmission: 0,
          lightBlock: 15,
          flags: 70,
          soundType: 'stone',
        },
        'minecraft:oak_slab': {
          properties: [
            ['type', ['top', 'bottom', 'double']],
            ['waterlogged', ['true', 'false']],
          ],
          defaultState: 3,
          collision: { by: [0], values: [2, 2, 1] },
          outline: { by: [0], values: [2, 2, 1] },
          lightEmission: 0,
          lightBlock: { by: [0, 1], values: [1, 0, 1, 0, 15, 15] },
          flags: 0,
          soundType: 'wood',
          fluid: { by: [1], values: ['minecraft:water#8', null] },
        },
      },
    },
    surfaces: { 'minecraft:ice': { friction: 0.98 } },
    offsets: { 'minecraft:bamboo': { xz: 0.25, collision: true, outline: true } },
    soundTypes: { stone: { break: 'minecraft:block.stone.break', volume: 1, pitch: 1 } },
    mobLife: {
      hand: { damage: 1, attackSpeed: 4 },
      hurtTicks: 10,
      removeAfterDeathTicks: 20,
      cooldownFloor: 0.2,
      items: { 'minecraft:iron_sword': { damage: 6, attackSpeed: 1.6 } },
    },
    fuel: { 'minecraft:lava_bucket': { ticks: 20_000, remainder: 'minecraft:bucket' } },
    light: { max: 15, skyFull: 15 },
  };

  it('lets a target load its preview facts on first use, outside the plugin-facing facts', async () => {
    expectTypeOf<Target['loadPreviewFacts']>().toEqualTypeOf<
      (() => Promise<PreviewFacts>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadPreviewFacts');
    const target: Target = { ...testTarget, loadPreviewFacts: async () => facts };
    expect(await target.loadPreviewFacts?.()).toBe(facts);
    const bare: Target = testTarget;
    expect(bare.loadPreviewFacts).toBeUndefined();
  });

  it('types the parts of the preview facts', () => {
    expectTypeOf<keyof PreviewFacts>().toEqualTypeOf<
      | 'blockStates'
      | 'surfaces'
      | 'offsets'
      | 'soundTypes'
      | 'mobLife'
      | 'fuel'
      | 'light'
      | 'solidFlips'
      | 'frames'
    >();
    expectTypeOf<PreviewFacts['blockStates']>().toEqualTypeOf<BlockStateTable>();
    expectTypeOf<BlockStateTable['shapes'][number][number]>().toEqualTypeOf<ShapeBox>();
    expectTypeOf<BlockStateRows['collision']>().toEqualTypeOf<StateField<number>>();
    expectTypeOf<BlockStateRows['soundType']>().toEqualTypeOf<StateField<string | null>>();
    expectTypeOf<PreviewFacts['surfaces'][string]>().toEqualTypeOf<SurfaceFacts>();
    expectTypeOf<PreviewFacts['offsets'][string]>().toEqualTypeOf<PlantOffsetFacts>();
    expectTypeOf<PreviewFacts['soundTypes'][string]>().toEqualTypeOf<SoundTypeFacts>();
    expectTypeOf<MobLifeFacts['hand']>().toEqualTypeOf<ItemCombatFacts>();
    expectTypeOf<PreviewFacts['fuel'][string]>().toEqualTypeOf<FuelFacts>();
    expectTypeOf<PreviewFacts['light']>().toEqualTypeOf<LightFacts>();
    // A field is one value, or a table over the properties it depends on, the last fastest.
    const slab = facts.blockStates.blocks['minecraft:oak_slab'];
    const light = slab?.lightBlock;
    expect(typeof light === 'object' && light.values.length).toBe(6);
  });
});

describe('1.48.0 additions', () => {
  const frames: RedstoneItemFrameHandFacts = {
    solidBoundsAverage: 0.7291666,
    solidIfWholeHeight: true,
    sideOnly: ['repeater', 'comparator'],
    box: [2, 15, 2, 14, 16, 14],
    offset: 0.031,
    rotationSteps: 8,
    firstCheck: 100,
    period: 101,
    actions: {
      hang: {
        events: ['entity_place'],
        sound: 'entity.item_frame.place',
        glowSound: 'entity.glow_item_frame.place',
      },
      fill: {
        events: ['block_change'],
        sound: 'entity.item_frame.add_item',
        glowSound: 'entity.glow_item_frame.add_item',
      },
      turn: {
        events: ['block_change'],
        sound: 'entity.item_frame.rotate_item',
        glowSound: 'entity.glow_item_frame.rotate_item',
      },
      empty: {
        events: ['block_change'],
        sound: 'entity.item_frame.remove_item',
        glowSound: 'entity.glow_item_frame.remove_item',
      },
      take_down: {
        events: ['entity_die', 'block_change'],
        sound: 'entity.item_frame.break',
        glowSound: 'entity.glow_item_frame.break',
      },
      fall: {
        events: ['block_change'],
        sound: 'entity.item_frame.break',
        glowSound: 'entity.glow_item_frame.break',
      },
    },
    takeDownDieSource: 'player',
  };

  it('types the game event table and what each change sends', () => {
    expectTypeOf<VibrationEventName>().toEqualTypeOf<string>();
    expectTypeOf<RedstoneVibrationFacts['events']>().toEqualTypeOf<
      readonly RedstoneVibrationEventFacts[] | undefined
    >();
    expectTypeOf<keyof RedstoneVibrationEventFacts>().toEqualTypeOf<
      'name' | 'frequency' | 'radius' | 'heard' | 'silencedBySneaking'
    >();
    expectTypeOf<keyof RedstoneCauseEventPair>().toEqualTypeOf<'on' | 'off'>();
    const causes: NonNullable<RedstoneVibrationFacts['causeEvents']> = {
      block_destroy: 'block_destroy',
      lever: { on: 'block_activate', off: 'block_deactivate' },
      dust: null,
    };
    expect(causes.player).toBeUndefined();
    expectTypeOf<keyof typeof causes>().toEqualTypeOf<RedstoneChangeCause>();
  });

  it('types the tags, the comparator, resonance and the cadence as optional members', () => {
    expectTypeOf<RedstoneVibrationFacts['occluders']>().toEqualTypeOf<
      readonly string[] | undefined
    >();
    expectTypeOf<RedstoneVibrationFacts['dampeners']>().toEqualTypeOf<
      RedstoneVibrationDampenerFacts | undefined
    >();
    expectTypeOf<RedstoneVibrationFacts['comparatorReads']>().toEqualTypeOf<
      RedstoneComparatorSensorReading | undefined
    >();
    expectTypeOf<RedstoneVibrationFacts['resonance']>().toEqualTypeOf<
      RedstoneResonanceFacts | undefined
    >();
    expectTypeOf<RedstoneVibrationFacts['stepCadence']>().toEqualTypeOf<
      RedstoneStepCadenceFacts | undefined
    >();
    expectTypeOf<keyof RedstoneStepCadenceFacts>().toEqualTypeOf<
      'walk' | 'sprint' | 'swim' | 'mob'
    >();
    const reads: RedstoneComparatorSensorReading = { from: 2, until: 2 };
    expect(reads.from + reads.until).toBe(4);
  });

  it('types item frames by hand and the flip list of the preview facts', () => {
    expectTypeOf<PreviewFacts['frames']>().toEqualTypeOf<RedstoneItemFrameHandFacts | undefined>();
    expectTypeOf<RedstoneFacts>().not.toHaveProperty('frames');
    expectTypeOf<RedstoneItemFrameHandFacts['box']>().toEqualTypeOf<ShapeBox>();
    expectTypeOf<RedstoneItemFrameAction>().toEqualTypeOf<
      'hang' | 'fill' | 'turn' | 'empty' | 'take_down' | 'fall'
    >();
    expectTypeOf<
      RedstoneItemFrameHandFacts['actions'][RedstoneItemFrameAction]
    >().toEqualTypeOf<RedstoneItemFrameActionFacts>();
    expectTypeOf<PreviewFacts['solidFlips']>().toEqualTypeOf<readonly string[] | undefined>();
    expect(Object.keys(frames.actions)).toHaveLength(6);
  });

  it('keeps the deprecated button member', () => {
    const buttons: RedstoneButtonFacts = { arrowHoldsWooden: true, releaseAfterArrowGone: 1 };
    expect(buttons.releaseAfterArrowGone).toBe(1);
  });
});

describe('1.49.0 additions', () => {
  const facts: DispenseBehaviourFacts = {
    component: 'dispense_behavior',
    types: [
      { id: 'drop_item', settings: [] },
      {
        id: 'shoot_projectile',
        settings: ['scale', 'offset', 'uncertainty', 'power', 'sound'],
        optional: ['sound'],
      },
    ],
    vanilla: [
      { id: 'boat', types: ['place_boat', 'drop_item'], items: ['*_boat'], itemCount: 2 },
      { id: 'default', types: ['drop_item'], items: [], itemCount: 1 },
    ],
    fallback: 'default',
    dropper: 'dropper',
  };

  it('types the versioned data folders and the dispense behaviours', () => {
    // Since 1.54.0 the union has more members (the 1.54.0 additions below pin it whole).
    expectTypeOf<'dispense_behavior'>().toExtend<VersionedDataFolderKey>();
    expectTypeOf<TargetFacts['folders']['dataSince']>().toEqualTypeOf<
      Readonly<Partial<Record<VersionedDataFolderKey, string>>> | undefined
    >();
    expectTypeOf<ItemFacts['dispenseBehaviours']>().toEqualTypeOf<
      DispenseBehaviourFacts | undefined
    >();
    expectTypeOf<
      DispenseBehaviourFacts['types'][number]
    >().toEqualTypeOf<DispenseBehaviourTypeFacts>();
    expectTypeOf<
      DispenseBehaviourFacts['vanilla'][number]
    >().toEqualTypeOf<VanillaDispenseBehaviourFacts>();
    expect(facts.vanilla.map((one) => one.id)).toEqual(['boat', 'default']);
  });
});

describe('1.50.0 additions', () => {
  const history: PackHistory = {
    releases: [
      {
        name: 'newer',
        data: { major: 9, minor: 1 },
        resource: { major: 7, minor: 0 },
        released: '2026-02-01',
      },
      {
        name: 'older',
        data: { major: 4, minor: 0 },
        resource: { major: 4, minor: 0 },
        released: '2025-01-01',
      },
    ],
    renames: [{ from: 'loot_tables', to: 'loot_table', since: { major: 6, minor: 0 } }],
  };

  it('lets a target load its pack history on first use, outside the plugin-facing facts', async () => {
    expectTypeOf<Target['loadPackHistory']>().toEqualTypeOf<
      (() => Promise<PackHistory>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadPackHistory');
    expectTypeOf<PackHistory['releases'][number]>().toEqualTypeOf<PackHistoryRelease>();
    expectTypeOf<PackHistory['renames'][number]>().toEqualTypeOf<PackFolderRename>();
    const target: Target = { ...testTarget, loadPackHistory: async () => history };
    expect(await target.loadPackHistory?.()).toBe(history);
    const bare: Target = testTarget;
    expect(bare.loadPackHistory).toBeUndefined();
  });
});

describe('1.51.0 additions', () => {
  it('lets a kind hold id spaces and names an element by its kind where ids are shared', () => {
    expectTypeOf<ElementKind['idSpaces']>().toEqualTypeOf<readonly string[] | undefined>();
    expectTypeOf<Problem['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ElementPatch['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ElementPatchOrigin['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<SetValueChange['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<UnsetValueChange['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<RenameElementChange['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<RemoveElementChange['elementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PluginSelection['openElementKind']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PluginSelection['elementKinds']>().toEqualTypeOf<readonly string[] | undefined>();

    const kind: ElementKind = {
      id: 'example:thing',
      schema: '::example::Thing',
      folder: 'thing',
      idSpaces: ['tag/item'],
      lower: () => [],
    };
    expect(kind.idSpaces).toEqual(['tag/item']);
    const patch: ElementPatch = {
      elementId: 'example:ruby',
      elementKind: 'minecraft:item_definition',
      path: ['model'],
      value: {},
      origin: { elementId: 'example:rules', elementKind: 'example:rules', pointer: '' },
    };
    expect(patch.origin.elementKind).toBe('example:rules');
    const selection: PluginSelection = {
      openElementId: 'example:ruby',
      openElementKind: 'minecraft:block_definition',
      elementIds: ['example:ruby', 'example:ruby'],
      elementKinds: ['minecraft:block_definition', 'minecraft:item_definition'],
    };
    expect(selection.elementKinds).toHaveLength(2);
    // Without the new members, everything compiles as before.
    const old: SetValueChange = { op: 'set', elementId: 'example:ruby', path: [], value: {} };
    expect(old.elementKind).toBeUndefined();
  });
});
