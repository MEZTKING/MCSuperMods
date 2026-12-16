package dev.mcsupermods.runtime.registry;

import java.util.Set;
import java.util.function.BiFunction;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam (ADR 0038 D2, ADR 0074 D2, ADR 0158 D8): a block entity type of the runtime's own, not yet registered.
 * NeoForge 1.21.11 (B1417): NeoForge makes {@link BlockEntityType}'s constructor public (checked with {@code javap},
 * 2026-12-16), so the type is made as on 26.x, where Fabric 1.21.11 needs its builder.
 */
public final class OwnBlockEntityTypes {
    private OwnBlockEntityTypes() {}

    /** A type whose block entities {@code factory} makes, valid in {@code block}. */
    public static <T extends BlockEntity> BlockEntityType<T> create(BiFunction<BlockPos, BlockState, T> factory, Block block) {
        return new BlockEntityType<>(factory::apply, Set.of(block));
    }
}
