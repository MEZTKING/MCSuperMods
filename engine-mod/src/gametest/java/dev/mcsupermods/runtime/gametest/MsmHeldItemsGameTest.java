package dev.mcsupermods.runtime.gametest;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.util.Unit;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.projectile.arrow.AbstractArrow;
import net.minecraft.world.item.CrossbowItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.phys.AABB;

/**
 * Items in mobs' hands and the bow pose on the server (ADR 0142 D6; B1006) on the {@code hi_*} definitions in
 * {@code msm/msm_test/entity/}: {@code msm:held_items} at spawn in vanilla's hand slots with their drop chances, a
 * broken item leaving its hand empty, the drop chances at work (1 always, 0 never, 0.5 by a seeded random, the same twice),
 * and a bow or crossbow used for {@code charge_ticks} while the mob charges with one arrow of the runtime's own fired as
 * the use ends.
 */
public class MsmHeldItemsGameTest {
    private static final String ARENA = "msm_runtime_gametest:arena";
    private static final BlockPos WEST = new BlockPos(2, 1, 5);
    private static final BlockPos AT = new BlockPos(1, 1, 1);

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    @SuppressWarnings("unchecked")
    private static <T extends Mob> EntityType<T> type(String path) {
        return (EntityType<T>) BuiltInRegistries.ENTITY_TYPE.getValue(id(path));
    }

    /** A spawn that runs {@code finalizeSpawn}, as a spawn egg does ({@code GameTestHelper.spawn} does not). */
    private static Mob spawnFinalized(GameTestHelper helper, String path, BlockPos at) {
        Mob mob = type(path).spawn(helper.getLevel(), helper.absolutePos(at), EntitySpawnReason.SPAWN_ITEM_USE);
        helper.assertTrue(mob != null, "no " + path + " spawned");
        // As GameTestHelper.spawn does: a spawn-egg mob is not kept, so vanilla's Mob.checkDespawn discards it at once
        // when the nearest player is over 128 blocks away, and the mock players of other tests stay in the level wherever
        // their tests left them (the Windows release run of 2026-12-11: three tests' mobs were discarded after one tick,
        // so they never drew a bow or refreshed their hitbox).
        mob.setPersistenceRequired();
        return mob;
    }

    /**
     * Kills {@code mob} as a player would: vanilla drops a mob's equipment only for a kill by a player (or a chance above
     * 1), so {@code drop_chance} is the chance of a player's kill.
     */
    @SuppressWarnings("removal")
    private static void killByPlayer(GameTestHelper helper, Mob mob, ServerPlayer[] player) {
        if (player[0] == null) {
            player[0] = helper.makeMockServerPlayerInLevel();
        }
        ServerLevel level = helper.getLevel();
        mob.hurtServer(level, level.damageSources().playerAttack(player[0]), 1000f);
    }

    private static List<ItemEntity> dropped(GameTestHelper helper, Mob mob, Item item) {
        return helper.getLevel().getEntitiesOfClass(ItemEntity.class, new AABB(mob.blockPosition()).inflate(3),
                e -> e.getItem().is(item));
    }

    @GameTest
    public void heldItemsAtSpawnWithTheirDropChances(GameTestHelper helper) {
        Mob holder = spawnFinalized(helper, "hi_holder", AT);
        helper.assertTrue(holder.getMainHandItem().is(Items.IRON_SWORD), "main hand holds " + holder.getMainHandItem());
        helper.assertValueEqual(holder.getMainHandItem().get(DataComponents.CUSTOM_NAME), Component.literal("Old blade"),
                "the main-hand item's components");
        helper.assertTrue(holder.getOffhandItem().is(Items.SHIELD), "off hand holds " + holder.getOffhandItem());
        helper.assertValueEqual(holder.getDropChances().byEquipment(EquipmentSlot.MAINHAND), 1.0f, "main-hand drop chance");
        helper.assertValueEqual(holder.getDropChances().byEquipment(EquipmentSlot.OFFHAND), 1.0f, "off-hand drop chance");
        helper.assertFalse(holder.isLeftHanded(), "a mob with held items is right-handed");

        Mob half = spawnFinalized(helper, "hi_half", AT.east(2));
        helper.assertValueEqual(half.getMainHandItem().getCount(), 3, "main-hand count");
        helper.assertValueEqual(half.getDropChances().byEquipment(EquipmentSlot.OFFHAND), 0.5f, "off-hand drop chance");

        Mob broken = spawnFinalized(helper, "hi_broken", AT.south(2));
        helper.assertTrue(broken.getMainHandItem().isEmpty(), "an unknown item leaves the main hand empty: " + broken.getMainHandItem());
        helper.assertTrue(broken.getOffhandItem().is(Items.STICK), "the other hand still gets its item");
        helper.assertValueEqual(broken.getDropChances().byEquipment(EquipmentSlot.MAINHAND), 0.085f, "the default drop chance");

        Mob plain = helper.spawn(type("hi_holder"), AT.south(4));
        helper.assertTrue(plain.getMainHandItem().isEmpty(), "a mob made without finalizeSpawn (a load) gets no items");
        for (Mob mob : List.of(holder, half, broken, plain)) {
            mob.discard();
        }
        helper.succeed();
    }

    /**
     * Chance 1 drops both hands' items and chance 0 none. Vanilla wears a dropped item that can wear out (a chance of 1
     * or less, {@code Mob.dropCustomDeathLoot}): its damage is {@code max - nextInt(1 + nextInt(max - 3))}, which is the
     * whole of it about one time in 40 for the iron sword and one in 50 for the shield. 26.3 drops such an item worn
     * through, 26.4's {@code Entity.spawnAtLocation} drops nothing for a broken stack, so on 26.4 the sword or the shield
     * was missing in about one run in 20 (B1006's flake: over 2000 seeded kills 54 swords and 45 shields, the same seeds
     * on both versions, dropped worn through on 26.3 and not at all on 26.4). The test makes the two items unbreakable
     * before the kill, so it checks the drop chance alone: vanilla's wear roll is not ours.
     */
    @GameTest
    public void dropChanceOneDropsBothAndZeroDropsNone(GameTestHelper helper) {
        ServerPlayer[] player = {null};
        Mob holder = spawnFinalized(helper, "hi_holder", AT);
        holder.getMainHandItem().set(DataComponents.UNBREAKABLE, Unit.INSTANCE);
        holder.getOffhandItem().set(DataComponents.UNBREAKABLE, Unit.INSTANCE);
        killByPlayer(helper, holder, player);
        helper.assertValueEqual(dropped(helper, holder, Items.IRON_SWORD).size(), 1, "dropped swords (chance 1)");
        helper.assertValueEqual(dropped(helper, holder, Items.SHIELD).size(), 1, "dropped shields (chance 1)");

        Mob archer = spawnFinalized(helper, "hi_archer", AT.east(4));
        helper.assertTrue(archer.getMainHandItem().is(Items.BOW), "hi_archer holds " + archer.getMainHandItem());
        killByPlayer(helper, archer, player);
        helper.assertTrue(dropped(helper, archer, Items.BOW).isEmpty(), "a bow dropped at chance 0");
        helper.succeed();
    }

    /** Kills 40 {@code hi_half} mobs with the seeds 0 to 39 and records which dropped their main-hand sticks. */
    private static boolean[] seededDrops(GameTestHelper helper, ServerPlayer[] player) {
        ServerLevel level = helper.getLevel();
        boolean[] out = new boolean[40];
        for (int seed = 0; seed < out.length; seed++) {
            Mob mob = spawnFinalized(helper, "hi_half", AT);
            mob.getRandom().setSeed(seed);
            killByPlayer(helper, mob, player);
            List<ItemEntity> sticks = dropped(helper, mob, Items.STICK);
            out[seed] = !sticks.isEmpty();
            for (ItemEntity item : level.getEntitiesOfClass(ItemEntity.class, new AABB(mob.blockPosition()).inflate(3))) {
                item.discard();
            }
        }
        return out;
    }

    @GameTest(maxTicks = 40)
    public void halfDropChanceBySeededRandom(GameTestHelper helper) {
        ServerPlayer[] player = {null};
        boolean[] first = seededDrops(helper, player);
        boolean[] second = seededDrops(helper, player);
        int drops = 0;
        for (int i = 0; i < first.length; i++) {
            helper.assertValueEqual(second[i], first[i], "seed " + i + " drops the same twice");
            drops += first[i] ? 1 : 0;
        }
        // Chance 0.5 over 40 seeds: about 20, never all or none (8 to 32 is five standard deviations either side).
        helper.assertTrue(drops >= 8 && drops <= 32, drops + " of 40 mobs dropped their stick at chance 0.5");
        helper.succeed();
    }

    /** What the bow pose test records each tick. */
    private static final class Use {
        long started = -1;
        long ended = -1;
        int ticksUsing;
        int arrowsWhileUsing;
        int arrowsAtEnd = -1;
    }

    private static int arrows(GameTestHelper helper, Mob shooter) {
        return helper.getLevel().getEntitiesOfClass(AbstractArrow.class, new AABB(shooter.blockPosition()).inflate(16),
                a -> a.getOwner() == shooter).size();
    }

    /** Records the first use of the main-hand launcher of {@code path} aiming at a pig. */
    private static Use watchFirstUse(GameTestHelper helper, String path) {
        Mob pig = helper.spawnWithNoFreeWill(EntityTypes.PIG, WEST.east(6));
        Mob archer = spawnFinalized(helper, path, WEST);
        archer.setTarget(pig);
        Use use = new Use();
        helper.onEachTick(() -> {
            if (use.ended >= 0) {
                return;
            }
            if (archer.isUsingItem()) {
                if (use.started < 0) {
                    use.started = helper.getTick();
                }
                use.ticksUsing = archer.getTicksUsingItem();
                use.arrowsWhileUsing = Math.max(use.arrowsWhileUsing, arrows(helper, archer));
            } else if (use.started >= 0) {
                use.ended = helper.getTick();
                use.arrowsAtEnd = arrows(helper, archer);
            }
        });
        return use;
    }

    @GameTest(structure = ARENA, maxTicks = 120)
    public void bowIsUsedForChargeTicksAndOneArrowFliesAtTheEnd(GameTestHelper helper) {
        Use use = watchFirstUse(helper, "hi_archer");
        helper.succeedWhen(() -> {
            helper.assertTrue(use.ended >= 0, "the bow was never used and put down (started " + use.started + ")");
            // charge_ticks 20: the last tick seen while using reads about 19 or 20, by the order of the tick.
            helper.assertTrue(use.ticksUsing >= 18 && use.ticksUsing <= 21, "the bow was used " + use.ticksUsing + " ticks");
            helper.assertValueEqual(use.arrowsWhileUsing, 0, "arrows before the end of the charge");
            helper.assertValueEqual(use.arrowsAtEnd, 1, "arrows when the use ended");
        });
    }

    @GameTest(structure = ARENA, maxTicks = 120)
    public void crossbowIsUsedWhileChargingAndHoldsNoArrowAfter(GameTestHelper helper) {
        Use use = watchFirstUse(helper, "hi_crossbow");
        helper.succeedWhen(() -> {
            helper.assertTrue(use.ended >= 0, "the crossbow was never used and put down");
            helper.assertValueEqual(use.arrowsAtEnd, 1, "arrows when the use ended");
            List<Mob> shooters = new ArrayList<>(helper.getEntities(type("hi_crossbow")).stream().map(e -> (Mob) e).toList());
            helper.assertValueEqual(shooters.size(), 1, "crossbow shooters");
            helper.assertFalse(CrossbowItem.isCharged(shooters.getFirst().getMainHandItem()), "the crossbow is still loaded after the shot");
        });
    }
}
