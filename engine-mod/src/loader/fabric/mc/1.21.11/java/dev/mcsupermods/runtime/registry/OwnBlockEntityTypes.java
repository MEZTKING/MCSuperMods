package dev.mcsupermods.runtime.registry;

import java.util.function.BiFunction;
import net.fabricmc.fabric.api.object.builder.v1.block.entity.FabricBlockEntityTypeBuilder;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam (ADR 0038 D2, ADR 0074 D2, ADR 0158 D8): a block entity type of the runtime's own, not yet registered.
 * 1.21.11: {@link BlockEntityType}'s constructor is private, so Fabric's {@link FabricBlockEntityTypeBuilder} makes it
 * (checked with {@code javap}, 2026-12-16).
 */
public final class OwnBlockEntityTypes {
    private OwnBlockEntityTypes() {}

    /** A type whose block entities {@code factory} makes, valid in {@code block}. */
    public static <T extends BlockEntity> BlockEntityType<T> create(BiFunction<BlockPos, BlockState, T> factory, Block block) {
        return FabricBlockEntityTypeBuilder.<T>create(factory::apply, block).build();
    }
}
