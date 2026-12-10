package dev.mcsupermods.runtime.gametest;

import com.geckolib.animatable.GeoEntity;
import com.geckolib.cache.GeckoLibResources;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.events.Action;
import dev.mcsupermods.runtime.events.EventContext;
import dev.mcsupermods.runtime.events.EventListener;
import dev.mcsupermods.runtime.events.EventRunner;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.registry.MsmEntity;
import dev.mcsupermods.runtime.registry.GeoControllers;
import dev.mcsupermods.runtime.registry.MsmEntityRegistrar;
import dev.mcsupermods.runtime.registry.MsmGeoEntity;
import dev.mcsupermods.runtime.registry.MsmMob;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.util.Mth;
import net.minecraft.util.random.Weighted;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.SpawnPlacementTypes;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.entity.TamableAnimal;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.animal.cow.Cow;
import net.minecraft.world.entity.animal.pig.Pig;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.Biomes;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.phys.Vec3;

/**
 * Runtime v1 entity GameTests (ADR 0028) on the definitions in {@code msm/msm_test/entity/}:
 * {@code kitchen_sink} (every component and goal), {@code minimal}, {@code no_egg},
 * {@code monster_spawn}, {@code future_format}, and one definition per observable goal
 * ({@code wanderer}, {@code watcher}, {@code brawler}, {@code coward}, {@code follower}).
 *
 * <p>Every definition here has the default renderer {@code auto} (ADR 0072 D4), so it registers with GeckoLib
 * (the geo body) and without it ({@code -PwithoutGeckolib} and 26.4: the plain body), and every test runs in all
 * three variants; only {@code mx_geckolib_only} needs GeckoLib ({@code MsmMobBaseGameTest}).
 * GeckoLib types are touched only inside {@link Geo}, after {@link #geckolib()}. Movement tests run in the
 * {@code msm_runtime_gametest:arena} structure (stone floor, 9x9 interior, walls three high) and
 * never assert exact positions.
 */
public class MsmEntityGameTest {
    private static final String ARENA = "msm_runtime_gametest:arena";
    private static final BlockPos MID = new BlockPos(5, 1, 5);

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static boolean geckolib() {
        return FabricLoader.getInstance().isModLoaded("geckolib");
    }

    @SuppressWarnings("unchecked")
    private static EntityType<MsmEntity> type(String path) {
        return (EntityType<MsmEntity>) BuiltInRegistries.ENTITY_TYPE.getValue(id(path));
    }

    /**
     * Asserts that {@code paths} registered, with or without GeckoLib (renderer {@code auto}, ADR 0072 D4), and logged
     * no missing-GeckoLib error. Before B286 a run without GeckoLib registered no entity and stopped here; now it always
     * returns false, so every test runs on all three variants.
     */
    private static boolean withoutGeckolib(GameTestHelper helper, String... paths) {
        for (String path : paths) {
            helper.assertTrue(BuiltInRegistries.ENTITY_TYPE.containsKey(id(path)), path + " not registered");
            String file = "msm/msm_test/entity/" + path + ".json (mod msm_runtime_gametest): msm:animated_model needs the mod 'geckolib'";
            long count = MsmRuntime.report().errors().stream().filter(e -> e.startsWith(file)).count();
            helper.assertValueEqual(count, 0L, "missing-GeckoLib errors for " + path);
        }
        return false;
    }

    private static void assertNear(GameTestHelper helper, double actual, double expected, String what) {
        helper.assertTrue(Math.abs(actual - expected) < 1e-5, what + ": expected " + expected + ", got " + actual);
    }

    /** A player in the level (always creative when made; vanilla goals search the level's players). Removed by {@link #remove}. */
    @SuppressWarnings("removal") // the only GameTestHelper player that is in the level; no replacement in 26.3
    private static ServerPlayer playerInLevel(GameTestHelper helper, BlockPos pos) {
        ServerPlayer player = helper.makeMockServerPlayerInLevel();
        player.snapTo(helper.absoluteVec(Vec3.atBottomCenterOf(pos)));
        return player;
    }

    private static void remove(GameTestHelper helper, ServerPlayer player) {
        helper.getLevel().getServer().getPlayerList().remove(player);
    }

    private static double horizontal(Vec3 a, Vec3 b) {
        return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
    }

    /** Records events of one definition; lives across ticks, next to other tests' listeners. */
    private static final class Recorder implements EventListener, AutoCloseable {
        final Identifier owner;
        final List<String> events = new ArrayList<>();
        final List<Action> actions = new ArrayList<>();
        final List<EventContext> contexts = new ArrayList<>();
        /** Only this mob's events when set: other tests of the same batch run mobs of the same type at once. */
        private final Entity self;

        Recorder(String owner) {
            this(owner, null);
        }

        Recorder(String owner, Entity self) {
            this.owner = id(owner);
            this.self = self;
            EventRunner.addListener(this);
        }

        private boolean mine(Identifier owner, EventContext ctx) {
            return owner.equals(this.owner) && (self == null || ctx.entity() == self);
        }

        @Override
        public void onEvent(Identifier owner, Identifier event, int depth, EventContext ctx) {
            if (mine(owner, ctx)) {
                events.add(event.getPath() + "@" + depth);
                contexts.add(ctx);
            }
        }

        @Override
        public void onAction(Identifier owner, Identifier event, Action action, EventContext ctx) {
            if (mine(owner, ctx)) {
                actions.add(action);
            }
        }

        @Override
        public void close() {
            EventRunner.removeListener(this);
        }
    }

    /** GeckoLib types live here, so this test class loads without GeckoLib. */
    private static final class Geo {
        static boolean isGeo(Object entity) {
            return entity instanceof MsmGeoEntity;
        }

        static void trigger(MsmEntity entity, String controller, String animation) {
            ((MsmGeoEntity) entity).triggerAnim(controller, animation);
        }

        static String lookupKey(String path) {
            return GeckoLibResources.stripPrefixAndSuffix(Identifier.fromNamespaceAndPath("msm_test", path)).toString();
        }

        // GeckoLib bridge for states and variants (B296; ADR 0071 D3, D4, D6). GeoControllers is loaded only here.

        static Optional<String> loop(EntityComponents.AnimatedModel model, boolean sitting, boolean flying, boolean swimming, boolean moving) {
            return GeoControllers.loop(model, sitting, flying, swimming, moving);
        }

        static boolean sitting(Entity mob) {
            return GeoControllers.sitting((MsmMob) mob);
        }

        static boolean flying(Entity mob) {
            return GeoControllers.flying((MsmMob) mob);
        }

        static boolean swimming(Entity mob) {
            return GeoControllers.swimming((MsmMob) mob);
        }

        static Set<String> triggered(Entity mob) {
            return GeoControllers.triggerable(((MsmMob) mob).definition()).getOrDefault(EntityDefinition.TRIGGERED_CONTROLLER, Set.of());
        }

        /** The controllers GeckoLib made for {@code mob} (its manager, built on first use from the bridge's registration). */
        static Set<String> controllers(Entity mob) {
            GeoEntity geo = (GeoEntity) mob;
            return Set.copyOf(geo.getAnimatableInstanceCache().getManagerForId(mob.getId()).getAnimationControllers().keySet());
        }

        static void triggerAnim(Entity mob, String controller, String animation) {
            ((GeoEntity) mob).triggerAnim(controller, animation);
        }

        static Identifier texture(Entity mob) {
            return GeoControllers.texture((MsmMob) mob);
        }

        static Optional<String> hiddenBone(Entity mob) {
            return GeoControllers.hiddenBone((MsmMob) mob);
        }

        static float ageScale(Entity mob) {
            return GeoControllers.ageScale((MsmMob) mob);
        }
    }

    /** Spawns any runtime mob of {@code path} without AI. */
    @SuppressWarnings("unchecked")
    private static Mob spawnAny(GameTestHelper helper, String path, BlockPos pos) {
        return helper.spawnWithNoFreeWill((EntityType<Mob>) BuiltInRegistries.ENTITY_TYPE.getValue(id(path)), pos);
    }

    // Registration

    @GameTest
    public void kitchenSinkRegistersWithAttributesAndDimensions(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        EntityType<MsmEntity> sink = type("kitchen_sink");
        helper.assertValueEqual(sink.getCategory(), MobCategory.CREATURE, "category");
        helper.assertValueEqual(sink.getWidth(), 0.9f, "width");
        helper.assertValueEqual(sink.getHeight(), 1.6f, "height");
        helper.assertValueEqual(sink.getDimensions().eyeHeight(), 1.4f, "eye_height");
        helper.assertTrue(sink.fireImmune(), "fire_immune");
        helper.assertValueEqual(sink.getDefaultLootTable().orElseThrow().identifier(), id("entities/kitchen_sink"), "vanilla default loot id");
        helper.assertTrue(MsmRuntime.report().entities().contains(id("kitchen_sink")), "kitchen_sink missing from the report");
        MsmEntity mob = helper.spawnWithNoFreeWill(sink, MID);
        if (geckolib()) {
            helper.assertTrue(Geo.isGeo(mob), "kitchen_sink is not an MsmGeoEntity: " + mob.getClass());
        } else {
            helper.assertValueEqual(mob.getClass(), MsmEntity.class, "kitchen_sink body without GeckoLib");
        }
        helper.assertValueEqual(mob.getMaxHealth(), 30.0f, "msm:health max");
        helper.assertValueEqual(mob.getHealth(), 30.0f, "health");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.MOVEMENT_SPEED), 0.28, "msm:movement speed");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.FOLLOW_RANGE), 24.0, "msm:movement follow_range");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.KNOCKBACK_RESISTANCE), 0.2, "msm:movement knockback_resistance");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.ATTACK_DAMAGE), 4.0, "msm:attack damage");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.ATTACK_KNOCKBACK), 0.5, "msm:attack knockback");
        helper.assertValueEqual(mob.getLootTable().orElseThrow().identifier(), id("entities/kitchen_sink"), "Mob.getLootTable (type default)");
        helper.assertValueEqual(mob.definition().lootTable().orElseThrow(), id("entities/kitchen_sink_custom"), "definition loot_table");
        MsmRuntime.LOGGER.info("[msm_runtime] entity: {} registered as {} (health {}, speed {}, eye height {})", id("kitchen_sink"),
                mob.getClass().getSimpleName(), mob.getMaxHealth(), mob.getAttributeBaseValue(Attributes.MOVEMENT_SPEED),
                sink.getDimensions().eyeHeight());
        helper.succeed();
    }

    @GameTest
    public void minimalDefinitionUsesTheDefaults(GameTestHelper helper) {
        if (withoutGeckolib(helper, "minimal")) {
            return;
        }
        EntityType<MsmEntity> minimal = type("minimal");
        helper.assertValueEqual(minimal.getWidth(), 0.6f, "width");
        helper.assertValueEqual(minimal.getDimensions().eyeHeight(), 0.9f * 0.85f, "default eye height");
        helper.assertFalse(minimal.fireImmune(), "default not fire immune");
        helper.assertValueEqual(SpawnPlacements.getPlacementType(minimal), SpawnPlacementTypes.ON_GROUND, "default placement");
        helper.assertValueEqual(SpawnPlacements.getHeightmapType(minimal), Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, "default heightmap");
        MsmEntity mob = helper.spawnWithNoFreeWill(minimal, MID);
        helper.assertValueEqual(mob.getMaxHealth(), 20.0f, "default health");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.MOVEMENT_SPEED), 0.25, "default speed");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.FOLLOW_RANGE), 16.0, "default follow range");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.KNOCKBACK_RESISTANCE), 0.0, "default knockback resistance");
        assertNear(helper, mob.getAttributeBaseValue(Attributes.ATTACK_DAMAGE), 0.0, "no msm:attack");
        helper.assertTrue(BuiltInRegistries.ITEM.containsKey(id("minimal_spawn_egg")), "absent spawn_egg registers an egg");
        helper.succeed();
    }

    @GameTest
    public void spawnEggSpawnsTheTypeAndCountsAsAnItem(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink", "monster_spawn")) {
            return;
        }
        for (String path : List.of("kitchen_sink", "monster_spawn")) {
            Identifier eggId = id(path + "_spawn_egg");
            helper.assertTrue(BuiltInRegistries.ITEM.containsKey(eggId), "spawn egg " + eggId + " not registered");
            Item egg = BuiltInRegistries.ITEM.getValue(eggId);
            helper.assertTrue(egg instanceof SpawnEggItem, "egg is not a SpawnEggItem: " + egg);
            helper.assertTrue(SpawnEggItem.spawnsEntity(new ItemStack(egg), type(path)), "the spawn egg does not spawn " + path);
            helper.assertTrue(SpawnEggItem.byId(type(path)).map(Holder::value).orElse(null) == egg, "SpawnEggItem.byId does not find the egg");
            helper.assertTrue(MsmRuntime.report().items().contains(eggId), "the egg is not counted as an item");
        }
        helper.assertFalse(MsmRuntime.report().warnings().stream().anyMatch(w -> w.contains("unknown creative_tab") && w.contains("/entity/")),
                "egg tab reported unknown: " + MsmRuntime.report().warnings());
        helper.succeed();
    }

    @GameTest
    public void spawnEggFalseRegistersNoItem(GameTestHelper helper) {
        if (withoutGeckolib(helper, "no_egg")) {
            return;
        }
        helper.assertTrue(BuiltInRegistries.ENTITY_TYPE.containsKey(id("no_egg")), "no_egg not registered");
        helper.assertFalse(BuiltInRegistries.ITEM.containsKey(id("no_egg_spawn_egg")), "\"spawn_egg\": false registered an egg");
        helper.assertTrue(SpawnEggItem.byId(type("no_egg")).isEmpty(), "an egg spawns no_egg");
        helper.succeed();
    }

    @GameTest
    public void newerFormatIsRejected(GameTestHelper helper) {
        helper.assertFalse(BuiltInRegistries.ENTITY_TYPE.containsKey(id("future_format")), "format 2 entity registered");
        helper.assertTrue(MsmRuntime.report().errors().stream().anyMatch(e -> e.contains("entity/future_format.json")
                && e.contains("msm_runtime_gametest") && e.contains("format 2 is newer")), "no format error: " + MsmRuntime.report().errors());
        helper.succeed();
    }

    @GameTest
    public void geckolibDecidesWhetherEntitiesRegister(GameTestHelper helper) {
        // renderer auto (ADR 0072 D4): registered either way, a geo type exactly with GeckoLib
        List<String> auto = List.of("kitchen_sink", "minimal", "no_egg", "monster_spawn", "wanderer", "watcher", "brawler", "coward",
                "follower", "singer", "off_key", "ticker", "mx_animal", "mx_monster", "mx_swimmer", "mx_tame_on_mob", "mx_tempter", "mx_panicker");
        withoutGeckolib(helper, auto.toArray(String[]::new));
        int geo = geckolib() ? auto.size() + 1 : 0; // plus mx_geckolib_only, which needs GeckoLib; never mx_vanilla
        // The mob feature modules' own definitions (prefixes mv_, rg_, tb_, rd_, vb_, trader_, storage_, shoulder_, mob2_, hi_, vm_, em_) are counted by their own GameTests.
        long reported = MsmRuntime.report().entities().stream().filter(id -> !featureDefinition(id.getPath())).count();
        long geoTypes = MsmEntityRegistrar.geoTypes().stream()
                .filter(type -> !featureDefinition(BuiltInRegistries.ENTITY_TYPE.getKey(type).getPath())).count();
        helper.assertValueEqual((int) reported, auto.size() + 1 + (geckolib() ? 1 : 0), "entity types in the report");
        helper.assertValueEqual((int) geoTypes, geo, "geo types");
        helper.assertFalse(MsmRuntime.report().errors().stream().anyMatch(e -> e.contains("/entity/") && !e.contains("future_format.json")
                        && !e.contains("mx_tame_on_mob.json") && !(e.contains("mx_geckolib_only.json") && !geckolib())),
                "entity errors: " + MsmRuntime.report().errors());
        helper.succeed();
    }

    private static boolean featureDefinition(String path) {
        return path.startsWith("mv_") || path.startsWith("rg_") || path.startsWith("tb_") || path.startsWith("rd_")
                || path.startsWith("vb_") || path.startsWith("trader_") || path.startsWith("storage_") || path.startsWith("shoulder_")
                || path.startsWith("mob2_") || path.startsWith("hi_") || path.startsWith("vm_") || path.startsWith("em_");
    }

    // Goals

    /** RandomStrollGoal stops once noActionTime reaches 100, which only a nearby player resets; the test resets it each tick. */
    @GameTest(structure = ARENA, maxTicks = 1200)
    public void wanderMoves(GameTestHelper helper) {
        if (withoutGeckolib(helper, "wanderer")) {
            return;
        }
        MsmEntity mob = helper.spawn(type("wanderer"), MID);
        Vec3 start = mob.position();
        helper.onEachTick(() -> mob.setNoActionTime(0));
        helper.succeedWhen(() -> {
            double moved = horizontal(mob.position(), start);
            helper.assertTrue(moved > 1.5, "wanderer moved " + moved + " blocks");
            MsmRuntime.LOGGER.info("[msm_runtime] entity: wanderer moved {} blocks", moved);
        });
    }

    @GameTest(structure = ARENA, maxTicks = 1200)
    public void lookAtPlayerTurnsTheHead(GameTestHelper helper) {
        if (withoutGeckolib(helper, "watcher")) {
            return;
        }
        MsmEntity mob = helper.spawn(type("watcher"), MID);
        mob.setYRot(180.0f);
        mob.setYHeadRot(180.0f); // facing north; the player stands south
        ServerPlayer player = playerInLevel(helper, MID.south(3));
        float start = mob.getYHeadRot();
        helper.succeedWhen(() -> {
            double dx = player.getX() - mob.getX();
            double dz = player.getZ() - mob.getZ();
            float towards = (float) (Mth.atan2(dz, dx) * Mth.RAD_TO_DEG) - 90.0f;
            float off = Math.abs(Mth.wrapDegrees(mob.getYHeadRot() - towards));
            helper.assertTrue(off < 30.0f, "head yaw " + mob.getYHeadRot() + " is " + off + " degrees off the player (start " + start + ")");
            MsmRuntime.LOGGER.info("[msm_runtime] entity: watcher head yaw {} -> {} (player at {} degrees)", start, mob.getYHeadRot(), towards);
            remove(helper, player);
        });
    }

    /** A mock player is not in the level, so the target is set directly (B110); doHurtTarget fires on_attack. */
    @GameTest(structure = ARENA, maxTicks = 300)
    public void meleeAttackHurtsAPlayerAndFiresOnAttack(GameTestHelper helper) {
        if (withoutGeckolib(helper, "brawler")) {
            return;
        }
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        player.snapTo(helper.absoluteVec(Vec3.atBottomCenterOf(MID.east(2))));
        MsmEntity mob = helper.spawn(type("brawler"), MID);
        mob.setTarget(player);
        float start = player.getHealth();
        // Scoped to this mob: meleeAttackTargetsListedTypes and retaliateTargetsTheAttacker run brawlers in the same
        // batch, and their on_attack (a pig or cow hit, no player) came first on a Windows release run (2026-11-23).
        Recorder recorder = new Recorder("brawler", mob);
        helper.succeedWhen(() -> {
            if (mob.getTarget() == null) {
                mob.setTarget(player);
            }
            helper.assertTrue(player.getHealth() < start, "player not hurt yet (difficulty " + helper.getLevel().getDifficulty() + ")");
            helper.assertTrue(recorder.events.contains("hit@1"), "on_attack did not fire: " + recorder.events);
            helper.assertTrue(recorder.contexts.getFirst().player() == player, "on_attack context player is not the target");
            helper.assertTrue(recorder.actions.stream().anyMatch(a -> a instanceof Action.PlaySound), "play_sound did not run");
            recorder.close();
            MsmRuntime.LOGGER.info("[msm_runtime] entity: brawler hurt a mock player ({} -> {}) and fired {}", start, player.getHealth(),
                    recorder.events);
        });
    }

    @GameTest(structure = ARENA, maxTicks = 300)
    public void meleeAttackTargetsListedTypes(GameTestHelper helper) {
        if (withoutGeckolib(helper, "brawler")) {
            return;
        }
        Pig pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, MID.east(3));
        MsmEntity mob = helper.spawn(type("brawler"), MID.west(2));
        float start = pig.getHealth();
        helper.succeedWhen(() -> {
            helper.assertTrue(pig.getHealth() < start || !pig.isAlive(), "pig not hurt yet (target: " + mob.getTarget() + ")");
            MsmRuntime.LOGGER.info("[msm_runtime] entity: brawler attacked a pig by type ({} -> {})", start, pig.getHealth());
        });
    }

    @GameTest(structure = ARENA, maxTicks = 200)
    public void retaliateTargetsTheAttacker(GameTestHelper helper) {
        if (withoutGeckolib(helper, "brawler")) {
            return;
        }
        Cow cow = helper.spawnWithNoFreeWill(EntityTypes.COW, MID.east(3));
        MsmEntity mob = helper.spawn(type("brawler"), MID.west(2));
        // HurtByTargetGoal ignores a hurt whose timestamp equals its own (0 at first), and the mob's tick
        // count is 0 when spawned: hurt it a few ticks later.
        helper.runAfterDelay(5, () -> helper.hurt(mob, helper.getLevel().damageSources().mobAttack(cow), 1.0f));
        float start = cow.getHealth();
        // The cow is not in the brawler's targets; only HurtByTargetGoal picks it. Once picked, the
        // brawler may kill it before a later tick checks, so a hurt cow counts too.
        helper.succeedWhen(() -> {
            LivingEntity target = mob.getTarget();
            helper.assertTrue(target == cow || cow.getHealth() < start || !cow.isAlive(),
                    "brawler target is " + target + ", not the cow that hurt it");
        });
    }

    /** AvoidEntityGoal ignores creative players, so the in-level player is switched to survival. */
    @GameTest(structure = ARENA, maxTicks = 400)
    public void fleeIncreasesTheDistance(GameTestHelper helper) {
        if (withoutGeckolib(helper, "coward")) {
            return;
        }
        MsmEntity mob = helper.spawn(type("coward"), new BlockPos(4, 1, 5));
        ServerPlayer player = playerInLevel(helper, new BlockPos(2, 1, 5));
        player.setGameMode(GameType.SURVIVAL);
        double start = horizontal(mob.position(), player.position());
        helper.succeedWhen(() -> {
            double now = horizontal(mob.position(), player.position());
            helper.assertTrue(now > start + 2.0, "coward is " + now + " blocks from the player (start " + start + ")");
            MsmRuntime.LOGGER.info("[msm_runtime] entity: coward fled from {} to {} blocks", start, now);
            remove(helper, player);
        });
    }

    @GameTest(structure = ARENA, maxTicks = 400)
    public void followDecreasesTheDistance(GameTestHelper helper) {
        if (withoutGeckolib(helper, "follower")) {
            return;
        }
        MsmEntity mob = helper.spawn(type("follower"), new BlockPos(2, 1, 2));
        ServerPlayer player = playerInLevel(helper, new BlockPos(8, 1, 8));
        double start = horizontal(mob.position(), player.position());
        helper.succeedWhen(() -> {
            double now = horizontal(mob.position(), player.position());
            helper.assertTrue(now < start - 2.0, "follower is " + now + " blocks from the player (start " + start + ")");
            MsmRuntime.LOGGER.info("[msm_runtime] entity: follower closed from {} to {} blocks", start, now);
            remove(helper, player);
        });
    }

    // Triggers and actions

    @GameTest
    public void onHurtFiresWithPlayAnimation(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        MsmEntity mob = helper.spawnWithNoFreeWill(type("kitchen_sink"), MID);
        try (Recorder r = new Recorder("kitchen_sink")) {
            helper.hurt(mob, helper.getLevel().damageSources().generic(), 1.0f);
            helper.assertValueEqual(r.events, List.of("ouch@1"), "events fired");
            helper.assertTrue(r.contexts.getFirst().entity() == mob, "context entity");
            helper.assertTrue(r.contexts.getFirst().base().equals(mob.blockPosition()), "context base is the entity's block");
            helper.assertTrue(r.actions.stream().anyMatch(a -> a instanceof Action.PlayAnimation p && p.animation().equals("flinch")
                    && p.controller().equals(EntityDefinition.TRIGGERED_CONTROLLER)), "play_animation ran: " + r.actions);
        }
        helper.assertValueEqual(mob.getHealth(), 29.0f, "health after the hit");
        helper.succeed();
    }

    @GameTest
    public void onDeathFiresAndTheLootTableDrops(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        MsmEntity mob = helper.spawnWithNoFreeWill(type("kitchen_sink"), MID);
        try (Recorder r = new Recorder("kitchen_sink")) {
            helper.kill(mob);
            helper.assertValueEqual(r.events, List.of("shatter@1"), "events fired (no on_hurt for a lethal hit)");
        }
        helper.assertBlockPresent(Blocks.GOLD_BLOCK, MID.above());
        helper.succeedWhen(() -> {
            List<ItemEntity> drops = helper.getEntities(EntityTypes.ITEM, MID, 3.0);
            helper.assertTrue(drops.stream().anyMatch(i -> i.getItem().is(Items.EMERALD)), "loot_table did not drop an emerald: " + drops);
        });
    }

    @GameTest
    public void onInteractFiresForThePlayer(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        MsmEntity mob = helper.spawnWithNoFreeWill(type("kitchen_sink"), MID);
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        player.snapTo(helper.absoluteVec(Vec3.atBottomCenterOf(MID.east())));
        InteractionResult result;
        try (Recorder r = new Recorder("kitchen_sink")) {
            result = mob.interact(player, InteractionHand.MAIN_HAND, mob.position());
            helper.assertValueEqual(r.events, List.of("pat@1", "ouch@2"), "events fired");
            helper.assertTrue(r.contexts.getFirst().player() == player, "context player");
        }
        helper.assertTrue(result.consumesAction(), "interaction result " + result);
        int diamonds = 0;
        for (int i = 0; i < player.getInventory().getContainerSize(); i++) {
            ItemStack s = player.getInventory().getItem(i);
            if (s.is(Items.DIAMOND)) {
                diamonds += s.getCount();
            }
        }
        helper.assertValueEqual(diamonds, 2, "give_item diamonds");
        helper.succeed();
    }

    @GameTest
    public void playAnimationTriggersOnAGeoEntity(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        MsmEntity mob = helper.spawnWithNoFreeWill(type("kitchen_sink"), MID);
        helper.assertValueEqual(mob.definition().triggerableAnimations().get(EntityDefinition.TRIGGERED_CONTROLLER), Set.of("idle", "walk", "attack", "flinch", "slam"),
                "triggerable animations of msm_triggered");
        int before = mob.getEntityData().get(mob.animData());
        mob.playAnimation(EntityDefinition.TRIGGERED_CONTROLLER, "slam");
        helper.assertTrue(mob.getEntityData().get(mob.animData()) != before, "DATA_ANIM did not move on");
        if (!geckolib()) {
            helper.succeed(); // the rest is GeckoLib's own trigger and resource keys
            return;
        }
        Geo.trigger(mob, EntityDefinition.TRIGGERED_CONTROLLER, "not_in_the_file");
        Geo.trigger(mob, "no_such_controller", "attack");
        helper.assertValueEqual(Geo.lookupKey("geckolib/models/entity/golem.geo.json"), "msm_test:entity/golem", "geo model lookup key");
        helper.assertValueEqual(Geo.lookupKey("geckolib/animations/entity/golem_animations.animation.json"), "msm_test:entity/golem_animations",
                "animation lookup key");
        helper.succeed();
    }

    @GameTest
    public void playAnimationInABlockIsDroppedWithAWarning(GameTestHelper helper) {
        List<String> warnings = MsmRuntime.report().warnings();
        helper.assertTrue(warnings.stream().anyMatch(w -> w.contains("block/animated.json") && w.contains("play_animation 'wave'")),
                "no warning for play_animation in a block: " + warnings);
        BlockPos at = new BlockPos(2, 1, 2);
        helper.setBlock(at, BuiltInRegistries.BLOCK.getValue(id("animated")));
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        try (Recorder r = new Recorder("animated")) {
            helper.useBlock(at, player);
            helper.assertValueEqual(r.events, List.of("wave@1"), "the rest of the event runs");
            helper.assertFalse(r.actions.stream().anyMatch(a -> a instanceof Action.PlayAnimation), "play_animation kept: " + r.actions);
        }
        helper.assertTrue(player.getInventory().contains(new ItemStack(Items.STICK)), "give_item after the dropped action did not run");
        helper.succeed();
    }

    // Spawning and late checks

    /** Fabric's BiomeModifications.addSpawn on 26.3 writes the minecraft:gameplay/natural_mob_spawns attribute (B110). */
    @GameTest
    public void naturalSpawnsReachTheBiomes(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink", "monster_spawn")) {
            return;
        }
        var biomes = helper.getLevel().registryAccess().lookupOrThrow(Registries.BIOME);
        for (ResourceKey<Biome> key : List.of(Biomes.PLAINS, Biomes.FOREST, Biomes.BIRCH_FOREST)) {
            Weighted<MobSpawnSettings.SpawnerData> entry = spawn(biomes.getOrThrow(key).value(), MobCategory.CREATURE, type("kitchen_sink"));
            helper.assertTrue(entry != null, key.identifier() + " has no natural spawn for kitchen_sink");
            helper.assertValueEqual(entry.weight(), 6, key.identifier() + " spawn weight");
        }
        helper.assertTrue(spawn(biomes.getOrThrow(Biomes.DESERT).value(), MobCategory.CREATURE, type("kitchen_sink")) == null,
                "desert must not spawn kitchen_sink");
        Weighted<MobSpawnSettings.SpawnerData> monster = spawn(biomes.getOrThrow(Biomes.DESERT).value(), MobCategory.MONSTER, type("monster_spawn"));
        helper.assertTrue(monster != null, "desert has no monster spawn for monster_spawn");
        helper.assertValueEqual(monster.weight(), 9, "monster spawn weight");
        helper.assertValueEqual(monster.value().count().minInclusive(), 2, "min_group");
        helper.assertValueEqual(monster.value().count().maxInclusive(), 4, "max_group");
        helper.assertValueEqual(SpawnPlacements.getHeightmapType(type("monster_spawn")), Heightmap.Types.WORLD_SURFACE, "heightmap");
        helper.assertValueEqual(SpawnPlacements.getPlacementType(type("monster_spawn")), SpawnPlacementTypes.ON_GROUND, "placement");
        MsmRuntime.LOGGER.info("[msm_runtime] entity: desert natural_mob_spawns has {} (weight {}, count {}-{})", id("monster_spawn"),
                monster.weight(), monster.value().count().minInclusive(), monster.value().count().maxInclusive());
        helper.succeed();
    }

    private static Weighted<MobSpawnSettings.SpawnerData> spawn(Biome biome, MobCategory category, EntityType<?> type) {
        MobSpawnSettings spawns = biome.getAttributes().applyModifier(EnvironmentAttributes.NATURAL_MOB_SPAWNS,
                EnvironmentAttributes.NATURAL_MOB_SPAWNS.defaultValue());
        return spawns.getMobsInCategory(category).unwrap().stream().filter(w -> w.value().type() == type).findFirst().orElse(null);
    }

    @GameTest
    public void unknownBiomesAndEntityTypesWarnAfterStartup(GameTestHelper helper) {
        if (withoutGeckolib(helper, "kitchen_sink")) {
            return;
        }
        List<String> warnings = MsmRuntime.report().warnings();
        helper.assertTrue(warnings.stream().anyMatch(w -> w.contains("entity/kitchen_sink.json") && w.contains("unknown biome in spawn.biomes msm_test:no_such_biome")),
                "no warning for the unknown biome: " + warnings);
        helper.assertTrue(warnings.stream().anyMatch(w -> w.contains("entity/kitchen_sink.json")
                && w.contains("unknown entity type in msm:ai_goals msm_test:no_such_mob")), "no warning for the unknown entity type: " + warnings);
        helper.assertFalse(warnings.stream().anyMatch(w -> w.contains("minecraft:plains") || w.contains("#minecraft:is_forest")
                || w.contains("minecraft:creeper") || w.contains("minecraft:desert")), "known ids reported unknown: " + warnings);
        helper.succeed();
    }

    // GeckoLib bridge for states and variants (B296). Without GeckoLib the vanilla renderer (B295) does this instead.

    private static EntityComponents.AnimatedModel model(String sit, String fly, String swim, String walk, String idle) {
        return new EntityComponents.AnimatedModel(id("entity/golem"), Optional.empty(), id("entity/golem"), 1.0f, Optional.ofNullable(idle),
                Optional.ofNullable(walk), Optional.empty(), 0, EntityComponents.Renderer.AUTO, Optional.ofNullable(sit),
                Optional.ofNullable(fly), Optional.ofNullable(swim), Optional.empty());
    }

    @GameTest
    public void geoMainLoopPicksSitThenSwimOrFlyThenWalkOrIdle(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        EntityComponents.AnimatedModel all = model("sit", "fly", "swim", "walk", "idle");
        helper.assertValueEqual(Geo.loop(all, true, true, true, true), Optional.of("sit"), "sitting wins");
        helper.assertValueEqual(Geo.loop(all, false, true, true, true), Optional.of("swim"), "moving in water");
        helper.assertValueEqual(Geo.loop(all, false, true, false, true), Optional.of("fly"), "moving in the air");
        helper.assertValueEqual(Geo.loop(all, false, false, false, true), Optional.of("walk"), "moving on the ground");
        helper.assertValueEqual(Geo.loop(all, false, true, true, false), Optional.of("idle"), "still in water or air");
        EntityComponents.AnimatedModel plain = model(null, null, null, "walk", "idle");
        helper.assertValueEqual(Geo.loop(plain, true, false, false, false), Optional.of("idle"), "sitting without sit");
        helper.assertValueEqual(Geo.loop(plain, false, true, false, true), Optional.of("walk"), "flying without fly");
        helper.assertValueEqual(Geo.loop(plain, false, false, true, true), Optional.of("walk"), "swimming without swim");
        helper.assertValueEqual(Geo.loop(model(null, null, null, null, null), false, false, false, true), Optional.empty(), "nothing named");
        helper.succeed();
    }

    @GameTest(structure = ARENA)
    public void geoStatesReadSittingFlyingAndSwimming(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        Mob pet = spawnAny(helper, "tb_pet", MID);
        helper.assertFalse(Geo.sitting(pet), "tb_pet sits when spawned");
        ((TamableAnimal) pet).setOrderedToSit(true);
        ((TamableAnimal) pet).setInSittingPose(true);
        helper.assertTrue(Geo.sitting(pet), "tb_pet in its sitting pose is not sitting");
        Mob flyer = spawnAny(helper, "mv_flyer", MID.above(2));
        Mob walker = spawnAny(helper, "minimal", MID.above(2).east());
        helper.assertTrue(Geo.flying(flyer), "a fly mode mob in the air is not flying");
        helper.assertFalse(Geo.flying(walker), "a walk mode mob in the air is flying");
        BlockPos water = MID.west(2);
        helper.setBlock(water, Blocks.WATER);
        Mob swimmer = spawnAny(helper, "minimal", water);
        helper.assertFalse(Geo.swimming(pet), "tb_pet on the floor is swimming");
        helper.succeedWhen(() -> helper.assertTrue(Geo.swimming(swimmer), "a mob in water is not swimming"));
    }

    @GameTest
    public void geoShootIsTriggerableOnTheTriggeredController(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        Mob archer = spawnAny(helper, "rg_archer", MID);
        helper.assertTrue(Geo.triggered(archer).contains("shoot"), "shoot is not triggerable: " + Geo.triggered(archer));
        helper.assertFalse(Geo.triggered(spawnAny(helper, "minimal", MID.east())).contains("shoot"), "shoot triggerable without msm:animated_model.shoot");
        Set<String> controllers = Geo.controllers(archer);
        helper.assertTrue(controllers.contains(EntityDefinition.MAIN_CONTROLLER) && controllers.contains(EntityDefinition.TRIGGERED_CONTROLLER),
                "controllers: " + controllers);
        Geo.triggerAnim(archer, EntityDefinition.TRIGGERED_CONTROLLER, "shoot"); // no tracking player: nothing is sent, nothing throws
        helper.succeed();
    }

    @GameTest
    public void geoTextureFollowsTheVariant(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        Mob coloured = spawnAny(helper, "vb_coloured", MID);
        ((MsmMob) coloured).driver().variants().setById("red");
        helper.assertValueEqual(Geo.texture(coloured), id("entity/vb_red"), "red variant texture");
        ((MsmMob) coloured).driver().variants().setById("blue");
        helper.assertValueEqual(Geo.texture(coloured), id("entity/vb_blue"), "blue variant texture");
        helper.assertValueEqual(Geo.texture(spawnAny(helper, "minimal", MID.east())), id("entity/golem"), "texture without variants");
        helper.succeed();
    }

    @GameTest
    public void geoSaddleBoneIsHiddenUntilSaddled(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        Mob horse = spawnAny(helper, "rd_horse", MID);
        helper.assertValueEqual(Geo.hiddenBone(horse), Optional.of("saddle"), "unsaddled rd_horse");
        horse.setItemSlot(EquipmentSlot.SADDLE, new ItemStack(Items.SADDLE));
        helper.assertValueEqual(Geo.hiddenBone(horse), Optional.empty(), "saddled rd_horse");
        helper.assertValueEqual(Geo.hiddenBone(spawnAny(helper, "rd_flyer", MID.east())), Optional.empty(), "no saddle_bone");
        helper.assertValueEqual(Geo.hiddenBone(spawnAny(helper, "minimal", MID.west())), Optional.empty(), "no msm:rideable");
        helper.succeed();
    }

    @GameTest
    public void geoBabiesDrawAtTheirAgeScale(GameTestHelper helper) {
        if (!geckolib()) {
            helper.succeed();
            return;
        }
        Mob farm = spawnAny(helper, "tb_farm", MID);
        assertNear(helper, Geo.ageScale(farm), 1.0, "adult age scale");
        farm.setBaby(true);
        assertNear(helper, Geo.ageScale(farm), 0.4, "baby age scale (baby_scale)");
        assertNear(helper, Geo.ageScale(spawnAny(helper, "minimal", MID.east())), 1.0, "a mob base");
        helper.succeed();
    }
}
