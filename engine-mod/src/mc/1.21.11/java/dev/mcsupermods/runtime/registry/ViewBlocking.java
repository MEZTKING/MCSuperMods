package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.block.state.BlockBehaviour;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the block property {@code isViewBlocking} (whether the camera inside the block
 * sees through it). 1.21.11: the predicate takes no box, and vanilla's stairs and slabs keep the default (checked with
 * {@code javap}, 2026-12-16), so {@link #nearPlaneIntersectsOutline} leaves the properties as they are.
 */
public final class ViewBlocking {
    private ViewBlocking() {}

    /** Never blocks the view (see-through blocks, as vanilla glass). */
    public static BlockBehaviour.Properties never(BlockBehaviour.Properties props) {
        return props.isViewBlocking((state, level, pos) -> false);
    }

    /** Stairs and slabs: 1.21.11's are vanilla's default. */
    public static BlockBehaviour.Properties nearPlaneIntersectsOutline(BlockBehaviour.Properties props) {
        return props;
    }
}
