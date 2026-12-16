package dev.mcsupermods.runtime.registry.mob;

import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerBossEvent;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.FluidTags;
import net.minecraft.util.Mth;
import net.minecraft.util.RandomSource;
import net.minecraft.world.BossEvent;
import net.minecraft.world.entity.AgeableMob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.TryFindLiquidGoal;
import net.minecraft.world.level.pathfinder.PathType;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the vanilla pieces of a mob's body whose names or signatures differ between
 * versions. 26.x: the fire path types are {@code FIRE} and {@code FIRE_IN_NEIGHBOR}; a stranded swimmer looks for water
 * with {@code TryFindLiquidGoal}; {@code AgeableMob.canAgeUp()} says whether food grows a baby; a boss bar takes its id;
 * a dimension keeps its own clock.
 */
public final class MobParts {
    private MobParts() {}

    /** The path type of a block on fire (a bee's and a parrot's cost: never). */
    public static final PathType IN_FIRE = PathType.FIRE;
    /** The path type of a block next to fire. */
    public static final PathType NEAR_FIRE = PathType.FIRE_IN_NEIGHBOR;

    /** A dolphin's goal for a swimmer on land: look for water. */
    public static Goal findWater(PathfinderMob mob) {
        return new TryFindLiquidGoal(mob, FluidTags.WATER);
    }

    /** Whether feeding grows {@code mob} up (vanilla's own check). */
    public static boolean canAgeUp(AgeableMob mob) {
        return mob.canAgeUp();
    }

    /** A boss bar of a mob, with an id drawn from the mob's {@code random}. */
    public static ServerBossEvent bossEvent(RandomSource random, Component name, BossEvent.BossBarColor colour,
            BossEvent.BossBarOverlay overlay) {
        return new ServerBossEvent(Mth.createInsecureUUID(random), name, colour, overlay);
    }

    /** The dimension's clock, or the Overworld's when its type names none, in ticks. */
    public static long clockTicks(ServerLevel level) {
        return level.dimensionType().defaultClock().isPresent() ? level.getDefaultClockTime() : level.getOverworldClockTime();
    }
}
