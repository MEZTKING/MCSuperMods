package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.components.Goal;
import dev.mcsupermods.runtime.loader.DefinitionException;
import dev.mcsupermods.runtime.loader.DefinitionParser;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.loader.ParseResult;
import dev.mcsupermods.runtime.loader.RawDefinition;
import dev.mcsupermods.runtime.registry.mob.MobBuckets;
import dev.mcsupermods.runtime.registry.mob.TradeSets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;
import net.fabricmc.fabric.api.biome.v1.BiomeModifications;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectionContext;
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricEntityType;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.tags.BlockTags;
import net.minecraft.tags.FluidTags;
import net.minecraft.world.Difficulty;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.SpawnPlacementType;
import net.minecraft.world.entity.SpawnPlacementTypes;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * Registers {@code msm/<ns>/entity/*.json} definitions (ADR 0028 D5): the entity type with default
 * attributes and spawn placement, the spawn egg and the natural spawn. The body class follows {@code base}
 * (ADR 0070 D1: {@link MsmEntity}, {@link MsmAnimal}, {@link MsmMonster}) and {@code msm:animated_model.renderer}
 * (ADR 0072 D4): {@code geckolib} needs GeckoLib (without it the definition logs one error and registers nothing),
 * {@code auto} is the GeckoLib body when GeckoLib is loaded and the plain body otherwise, {@code vanilla} is always the
 * plain body. GeckoLib types are reached only through {@link GeckolibEntities}, after checking that GeckoLib is loaded.
 */
public final class MsmEntityRegistrar {
    public static final String GECKOLIB = "geckolib";

    /** Ids checked after start-up, when every mod's content and the data packs exist. */
    private record LateCheck(String file, String what, String id) {}

    private static final Map<EntityType<?>, EntityDefinition> DEFINITIONS = new IdentityHashMap<>();
    private static final Map<Identifier, EntityType<? extends Mob>> TYPES = new LinkedHashMap<>();
    private static final List<EntityType<? extends Mob>> GEO_TYPES = new ArrayList<>();
    private static final List<LateCheck> LATE = new ArrayList<>();

    private MsmEntityRegistrar() {}

    public static Optional<EntityDefinition> definition(EntityType<?> type) {
        return Optional.ofNullable(DEFINITIONS.get(type));
    }

    /** Every entity type registered from definitions, by id. */
    public static Map<Identifier, EntityType<? extends Mob>> types() {
        return Collections.unmodifiableMap(TYPES);
    }

    /**
     * Types whose instances are geo bodies ({@code MsmGeoEntity}, {@code MsmGeoAnimal} or {@code MsmGeoMonster}); the
     * client entrypoint gives them a GeckoLib renderer. The other types are plain bodies, for the vanilla renderer (B295).
     */
    public static List<EntityType<? extends Mob>> geoTypes() {
        return Collections.unmodifiableList(GEO_TYPES);
    }

    /**
     * Registers every entity definition and returns the entity type ids; spawn egg ids go to
     * {@code items} (they count as items in the Phase 4 log line, ADR 0028 D5).
     */
    static List<Identifier> registerAll(List<RawDefinition> definitions, List<Identifier> items, List<String> errors, List<String> warnings) {
        boolean geckolib = FabricLoader.getInstance().isModLoaded(GECKOLIB);
        List<Identifier> registered = new ArrayList<>();
        for (RawDefinition raw : definitions) {
            if (!raw.kind().equals("entity")) {
                continue;
            }
            ParseResult<EntityDefinition> parsed = DefinitionParser.parseEntity(raw.json());
            MsmRegistrar.report(raw, parsed, errors, warnings);
            if (parsed.definition().isEmpty()) {
                continue;
            }
            EntityDefinition def = parsed.definition().get();
            EntityComponents.Renderer renderer = def.components().animatedModel().renderer();
            if (renderer == EntityComponents.Renderer.GECKOLIB && !geckolib) {
                // ADR 0028 D5, ADR 0072 D4: renderer geckolib needs GeckoLib; content jars nest it, so this only happens
                // with hand-made installs.
                String message = raw.describe() + ": msm:animated_model needs the mod 'geckolib', which is not loaded"
                        + " (renderer 'geckolib'); entity not registered";
                errors.add(message);
                MsmRuntime.LOGGER.error("[{}] {}", MsmRuntime.MOD_ID, message);
                continue;
            }
            try {
                if (BuiltInRegistries.ENTITY_TYPE.containsKey(raw.id())) {
                    throw new DefinitionException("entity type " + raw.id() + " is already registered");
                }
                Identifier eggId = raw.id().withSuffix("_spawn_egg");
                if (def.spawnEgg().isPresent() && BuiltInRegistries.ITEM.containsKey(eggId)) {
                    throw new DefinitionException("spawn egg id " + eggId + " is already registered");
                }
                MsmRegistrar.checkEvents(raw, def.events(), errors);
                boolean geo = renderer == EntityComponents.Renderer.GECKOLIB || (renderer == EntityComponents.Renderer.AUTO && geckolib);
                // ADR 0098 D3: msm:storage picks the bodies that are a HasCustomInventoryScreen (StorageBodies).
                boolean storage = def.components().storage().isPresent();
                EntityType<? extends Mob> type = switch (def.base()) {
                    case MOB -> register(raw.id(), def, geo ? GeckolibEntities.factory(storage)
                            : storage ? StorageBodies.StorageEntity::new : MsmEntity::new);
                    case ANIMAL -> register(raw.id(), def, geo ? GeckolibEntities.animalFactory(storage)
                            : storage ? StorageBodies.StorageAnimal::new : MsmAnimal::new);
                    case MONSTER -> register(raw.id(), def, geo ? GeckolibEntities.monsterFactory(storage)
                            : storage ? StorageBodies.StorageMonster::new : MsmMonster::new);
                };
                if (geo) {
                    GEO_TYPES.add(type);
                }
                registered.add(raw.id());
                if (def.components().trader().isPresent()) {
                    // ADR 0158 A7: an older version without data-driven trades registers the mob without trading.
                    TradeSets.leftOut().ifPresent(reason -> warnings.add(raw.describe() + ": components: msm:trader: " + reason));
                }
                if (def.spawnEgg().isPresent()) {
                    registerEgg(raw, eggId, def.spawnEgg().get(), type);
                    items.add(eggId);
                }
                MobBuckets.itemFor(raw.id(), def, type).ifPresent(bucket -> items.add(BuiltInRegistries.ITEM.getKey(bucket))); // ADR 0109 D1: the fish bucket
                def.spawn().ifPresent(spawn -> addSpawn(raw, spawn, def, type, errors));
                def.sounds().ifPresent(sounds -> sounds.ids().stream().distinct()
                        .forEach(sound -> LATE.add(new LateCheck(raw.describe(), "sound event in sounds", sound.toString()))));
                for (Identifier entityType : Goal.entityTypes(def.components().goals()).distinct().toList()) {
                    LATE.add(new LateCheck(raw.describe(), "entity type in msm:ai_goals", entityType.toString()));
                }
            } catch (DefinitionException | RuntimeException e) {
                MsmRegistrar.fail(errors, raw, e);
            }
        }
        return registered;
    }

    private static <T extends Mob> EntityType<T> register(Identifier id, EntityDefinition def, EntityType.EntityFactory<T> factory) {
        ResourceKey<EntityType<?>> key = ResourceKey.create(Registries.ENTITY_TYPE, id);
        EntityDefinition.Spawn spawn = def.spawn().orElse(null);
        SpawnPlacementType placement = spawn == null ? SpawnPlacementTypes.ON_GROUND : placement(spawn.placement());
        Heightmap.Types heightmap = spawn == null ? Heightmap.Types.MOTION_BLOCKING_NO_LEAVES : heightmap(spawn.heightmap());
        SpawnPlacements.SpawnPredicate<T> rule = rule(spawn == null ? EntityDefinition.Rule.MOB : spawn.rule());
        EntityType.Builder<T> builder = FabricEntityType.Builder.createMob(factory, category(def.category()), mob -> MobSpawnPlacement.set(
                        mob.defaultAttributes(() -> attributes(def.components())), placement, heightmap, rule))
                .sized(def.size().width(), def.size().height());
        if (def.eyeHeight().isPresent()) {
            builder = builder.eyeHeight(def.eyeHeight().get());
        }
        if (def.components().movementOrDefault().fireImmune()) {
            builder = builder.fireImmune();
        }
        if (def.components().bossBar().isPresent()) {
            builder = builder.clientTrackingRange(BOSS_TRACKING_RANGE); // ADR 0071 D5: the wither's 10 chunks
        }
        EntityType<T> type = builder.build(key);
        // The definition must be known before the first instance exists: registerGoals runs in the constructor.
        DEFINITIONS.put(type, def);
        Registry.register(BuiltInRegistries.ENTITY_TYPE, key, type);
        TYPES.put(id, type);
        return type;
    }

    /** Chunks; the wither's tracking range, for {@code msm:boss_bar} (ADR 0071 D5). */
    static final int BOSS_TRACKING_RANGE = 10;
    /** {@code Animal.createAnimalAttributes}'s tempt range, on every base: {@code TemptGoal} reads the attribute. */
    static final double TEMPT_RANGE = 10.0;

    /**
     * The same attributes for every base (an explicit value each, so the base class changes none): vanilla's mob
     * attributes, the definition's health, movement and attack, {@code tempt_range} (vanilla's animals' 10, which
     * {@code TemptGoal} reads on any base), {@code flying_speed} (ADR 0070 D3, default 0.4), {@code step_height} when
     * given (absent keeps vanilla's 0.6) and {@code jump_strength} from {@code msm:rideable.jump} when above 0 (ADR 0071
     * D3; 0 keeps vanilla's 0.42 so the mob still jumps on its own).
     */
    private static AttributeSupplier.Builder attributes(EntityComponents c) {
        EntityComponents.Movement movement = c.movementOrDefault();
        EntityComponents.Attack attack = c.attack().orElse(null);
        AttributeSupplier.Builder builder = Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, c.maxHealth())
                .add(Attributes.MOVEMENT_SPEED, movement.speed())
                .add(Attributes.FOLLOW_RANGE, movement.followRange())
                .add(Attributes.KNOCKBACK_RESISTANCE, movement.knockbackResistance())
                .add(Attributes.ATTACK_DAMAGE, attack == null ? 0.0 : attack.damage())
                .add(Attributes.ATTACK_KNOCKBACK, attack == null ? 0.0 : attack.knockback())
                .add(Attributes.TEMPT_RANGE, TEMPT_RANGE)
                .add(Attributes.FLYING_SPEED, movement.flyingSpeed());
        movement.stepHeight().ifPresent(step -> builder.add(Attributes.STEP_HEIGHT, step));
        c.rideable().filter(r -> r.jump() > 0).ifPresent(r -> builder.add(Attributes.JUMP_STRENGTH, r.jump()));
        return builder;
    }

    private static MobCategory category(EntityDefinition.Category category) {
        return MobCategory.valueOf(category.name()); // same constant names, see EntityDefinition.Category
    }

    private static SpawnPlacementType placement(EntityDefinition.Placement placement) {
        return switch (placement) {
            case ON_GROUND -> SpawnPlacementTypes.ON_GROUND;
            case IN_WATER -> SpawnPlacementTypes.IN_WATER;
            case IN_LAVA -> SpawnPlacementTypes.IN_LAVA;
            case NO_RESTRICTIONS -> SpawnPlacementTypes.NO_RESTRICTIONS;
        };
    }

    private static Heightmap.Types heightmap(EntityDefinition.HeightmapType heightmap) {
        return switch (heightmap) {
            case MOTION_BLOCKING_NO_LEAVES -> Heightmap.Types.MOTION_BLOCKING_NO_LEAVES;
            case MOTION_BLOCKING -> Heightmap.Types.MOTION_BLOCKING;
            case WORLD_SURFACE -> Heightmap.Types.WORLD_SURFACE;
            case OCEAN_FLOOR -> Heightmap.Types.OCEAN_FLOOR;
        };
    }

    /**
     * Vanilla spawn checks. {@code Monster.checkAnyLightMonsterSpawnRules} needs a {@code Monster}
     * type, so {@code any_light_monster} repeats its body: not peaceful, plus the mob rule. {@code animal} and
     * {@code water_animal} (ADR 0070 D6) repeat {@code Animal.checkAnimalSpawnRules} and
     * {@code WaterAnimal.checkSurfaceWaterAnimalSpawnRules} (bound to those classes' types; identical on 26.3 and 26.4,
     * read with javap on 2026-11-14) for any base.
     */
    private static <T extends Mob> SpawnPlacements.SpawnPredicate<T> rule(EntityDefinition.Rule rule) {
        return switch (rule) {
            case MOB -> Mob::checkMobSpawnRules;
            case MONSTER -> Monster::checkMonsterSpawnRules;
            case SURFACE_MONSTER -> Monster::checkSurfaceMonstersSpawnRules;
            case ANY_LIGHT_MONSTER -> (type, level, reason, pos, random) ->
                    level.getDifficulty() != Difficulty.PEACEFUL && Mob.checkMobSpawnRules(type, level, reason, pos, random);
            case ALWAYS -> (type, level, reason, pos, random) -> true;
            case ANIMAL -> (type, level, reason, pos, random) ->
                    level.getBlockState(pos.below()).is(BlockTags.ANIMALS_SPAWNABLE_ON)
                            && (EntitySpawnReason.ignoresLightRequirements(reason) || level.getRawBrightness(pos, 0) > 8);
            case WATER_ANIMAL -> (type, level, reason, pos, random) -> {
                int sea = level.getSeaLevel();
                return pos.getY() >= sea - 13 && pos.getY() <= sea && level.getFluidState(pos.below()).is(FluidTags.WATER)
                        && level.getBlockState(pos.above()).is(Blocks.WATER);
            };
        };
    }

    private static void registerEgg(RawDefinition raw, Identifier eggId, EntityDefinition.SpawnEgg settings, EntityType<? extends Mob> type) {
        ResourceKey<Item> key = ResourceKey.create(Registries.ITEM, eggId);
        SpawnEggItem egg = Registry.register(BuiltInRegistries.ITEM, key, new SpawnEggItem(Dispensing.spawnEgg(new Item.Properties().setId(key), type)));
        // CreativeModeTabs.SPAWN_EGGS is private in vanilla 26.3 and widened by Fabric API's creative tab module.
        MsmRegistrar.addToTab(raw, settings.creativeTab().orElse(CreativeModeTabs.SPAWN_EGGS.identifier()), egg);
    }

    /** {@code #ns:tag} entries are biome tags, other entries biome ids; the selector is their union. */
    private static void addSpawn(RawDefinition raw, EntityDefinition.Spawn spawn, EntityDefinition def, EntityType<? extends Mob> type,
            List<String> errors) {
        if (spawn.minGroup() > spawn.maxGroup()) {
            String message = raw.describe() + ": spawn: min_group " + spawn.minGroup() + " is above max_group " + spawn.maxGroup()
                    + "; natural spawn not registered";
            errors.add(message);
            MsmRuntime.LOGGER.error("[{}] {}", MsmRuntime.MOD_ID, message);
            return;
        }
        for (String entry : spawn.biomes()) {
            LATE.add(new LateCheck(raw.describe(), "biome in spawn.biomes", entry));
        }
        Predicate<BiomeSelectionContext> selector = BiomeSelection.of(spawn.biomes());
        BiomeModifications.addSpawn(selector, category(def.category()), type, spawn.weight(), spawn.minGroup(), spawn.maxGroup());
    }

    /**
     * Warns about ids that exist only once the server runs: biomes and biome tags (data packs),
     * entity types of other mods and the sound events of {@code sounds} (ADR 0057 D6; other mods may register them
     * after this runtime). {@code play_animation} names are not checked: the animation files
     * are client resources, unknown on a server; GeckoLib plays nothing for an unknown name.
     */
    static List<String> checkAfterStart(MinecraftServer server) {
        List<String> warnings = new ArrayList<>();
        for (LateCheck check : LATE) {
            boolean known = switch (check.what()) {
                case "biome in spawn.biomes" -> BiomeSelection.known(server, check.id());
                case "entity type in msm:ai_goals" -> BuiltInRegistries.ENTITY_TYPE.containsKey(Identifier.parse(check.id()));
                case "sound event in sounds" -> BuiltInRegistries.SOUND_EVENT.containsKey(Identifier.parse(check.id()));
                default -> true;
            };
            if (!known) {
                warnings.add(check.file() + ": unknown " + check.what() + " " + check.id()
                        + (check.what().startsWith("sound") ? "; the vanilla sound stays" : ""));
            }
        }
        return warnings;
    }
}
