package dev.mcsupermods.runtime.registry.mob;

import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerBossEvent;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.BossEvent;
import net.minecraft.world.entity.AgeableMob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.TryFindWaterGoal;
import net.minecraft.world.level.pathfinder.PathType;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the vanilla pieces of a mob's body whose names or signatures differ between
 * versions. 1.21.11 (checked with {@code javap}, 2026-12-16): the fire path types are {@code DAMAGE_FIRE} and
 * {@code DANGER_FIRE}; a stranded swimmer looks for water with {@code TryFindWaterGoal}; there is no
 * {@code canAgeUp()}, so food grows any baby, as vanilla's animals do there; a boss bar draws its own id; every dimension
 * reads the Overworld's day time.
 */
public final class MobParts {
    private MobParts() {}

    /** The path type of a block on fire (a bee's and a parrot's cost: never). */
    public static final PathType IN_FIRE = PathType.DAMAGE_FIRE;
    /** The path type of a block next to fire. */
    public static final PathType NEAR_FIRE = PathType.DANGER_FIRE;

    /** A dolphin's goal for a swimmer on land: look for water. */
    public static Goal findWater(PathfinderMob mob) {
        return new TryFindWaterGoal(mob);
    }

    /** Whether feeding grows {@code mob} up: any baby. */
    public static boolean canAgeUp(AgeableMob mob) {
        return mob.isBaby();
    }

    /** A boss bar of a mob; the game draws its id. */
    public static ServerBossEvent bossEvent(RandomSource random, Component name, BossEvent.BossBarColor colour,
            BossEvent.BossBarOverlay overlay) {
        return new ServerBossEvent(name, colour, overlay);
    }

    /** The day time every dimension reads, in ticks. */
    public static long clockTicks(ServerLevel level) {
        return level.getDayTime();
    }
}
