// Copied by MCSuperMods from its runtime (msm_runtime 1.5.36; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.registry.display;

import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * The block entity of a block whose {@code msm:display} has a model and that has neither {@code msm:container} nor
 * {@code msm:machine} (ADR 0142 D4): it holds nothing, saves nothing and never ticks; it exists so the client's
 * {@code MsmDisplayRenderer} has something to draw the model for. Its states ({@code powered}) reach the client as block
 * states already, so it sends no update packet.
 */
public class MsmDisplayBlockEntity extends BlockEntity {
    public MsmDisplayBlockEntity(BlockEntityType<?> type, BlockPos pos, BlockState state) {
        super(type, pos, state);
    }
}
