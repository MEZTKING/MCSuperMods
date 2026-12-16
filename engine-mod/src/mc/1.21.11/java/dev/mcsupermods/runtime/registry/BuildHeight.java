package dev.mcsupermods.runtime.registry;

import net.minecraft.core.BlockPos;
import net.minecraft.world.level.LevelHeightAccessor;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): whether a position is inside the level's build height. 1.21.11: there is no
 * {@code isInsideBuildHeight(BlockPos)}; its {@code isOutsideBuildHeight(BlockPos)} is the opposite (checked with
 * {@code javap}, 2026-12-16).
 */
public final class BuildHeight {
    private BuildHeight() {}

    public static boolean inside(LevelHeightAccessor level, BlockPos pos) {
        return !level.isOutsideBuildHeight(pos);
    }
}
