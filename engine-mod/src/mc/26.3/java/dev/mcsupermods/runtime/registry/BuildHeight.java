package dev.mcsupermods.runtime.registry;

import net.minecraft.core.BlockPos;
import net.minecraft.world.level.LevelHeightAccessor;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): whether a position is inside the level's build height. 26.x:
 * {@code LevelHeightAccessor.isInsideBuildHeight(BlockPos)}.
 */
public final class BuildHeight {
    private BuildHeight() {}

    public static boolean inside(LevelHeightAccessor level, BlockPos pos) {
        return level.isInsideBuildHeight(pos);
    }
}
