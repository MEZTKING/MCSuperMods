package dev.mcsupermods.runtime.registry;

import net.minecraft.core.BlockPos;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the block property {@code isViewBlocking} (whether the camera inside the block
 * sees through it). 26.x: the predicate takes the camera's near plane as a box, and vanilla's stairs and slabs block the
 * view only where their outline meets it.
 */
public final class ViewBlocking {
    private ViewBlocking() {}

    /** Never blocks the view (see-through blocks, as vanilla glass). */
    public static BlockBehaviour.Properties never(BlockBehaviour.Properties props) {
        return props.isViewBlocking((state, level, pos, box) -> false);
    }

    /** Stairs and slabs: vanilla's {@code Blocks.NEAR_PLANE_INTERSECTS_OUTLINE}. */
    public static BlockBehaviour.Properties nearPlaneIntersectsOutline(BlockBehaviour.Properties props) {
        return props.isViewBlocking(ViewBlocking::nearPlaneIntersectsOutline);
    }

    /** Vanilla's {@code Blocks.NEAR_PLANE_INTERSECTS_OUTLINE} (private there): the occlusion shape meets the box. */
    private static boolean nearPlaneIntersectsOutline(BlockState state, BlockGetter level, BlockPos pos, AABB nearPlane) {
        for (AABB box : state.getOcclusionShape().toAabbs()) {
            if (box.move(pos).intersects(nearPlane)) {
                return true;
            }
        }
        return false;
    }
}
